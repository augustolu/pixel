import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { ChunkManager } from './managers/ChunkManager';
import { PixelBatcher } from './managers/PixelBatcher';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: "*",
    }
});

import { RedisManager } from './managers/RedisManager';
import { CronManager } from './managers/CronManager';
import { calculatePixelCost, calculateGriefingPenalty, Pixel, Blueprint } from '@pixel/shared';

const chunkManager = new ChunkManager();
const redisManager = new RedisManager();
const pixelBatcher = new PixelBatcher(redisManager);

import { WorldStateManager } from './managers/WorldStateManager';
const worldStateManager = new WorldStateManager();

import prisma from './db';
import authRoutes from './routes/auth';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-123';

const broadcastUserCount = (ioServer: Server) => {
    const count = ioServer.engine.clientsCount;
    ioServer.emit('user_count_update', count);
};

// Initialize Cron Jobs
new CronManager();

// --- Economy (Persisted via Prisma) ---

const getBalance = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    return user?.coins ?? 0;
};

const updateBalance = async (userId: string, delta: number, socketOrIo: any) => {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { coins: { increment: delta } }
    });
    console.log(`[Balance Update] User: ${userId} | Delta: ${delta} | New: ${user.coins}`);
    socketOrIo.emit('balance_update', user.coins);
    return user.coins;
};

app.use((req, res, next) => {
    console.log(`[HTTP] ${req.method} ${req.url} - Origin: ${req.headers.origin}`);
    next();
});
app.use(cors({
    origin: '*', // Allow all for now to debug, can restrict to http://localhost:3000 later
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'token'],
    credentials: true,
    optionsSuccessStatus: 200
}));

// Explicit Pre-flight for all routes
app.options('*', cors());

app.use(express.json());
app.use('/auth', authRoutes);

// Socket Auth Middleware
io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication error: Token missing'));

    try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: { id: true, role: true }
        });

        if (!user) return next(new Error('Authentication error: User not found'));

        (socket as any).userId = user.id;
        (socket as any).userRole = user.role;
        next();
    } catch (err) {
        return next(new Error('Authentication error: Invalid token'));
    }
});

io.on('connection', async (socket) => {
    const userId = (socket as any).userId;
    console.log(`User connected: ${socket.id} (ID: ${userId})`);

    // Send initial balance
    const balance = await getBalance(userId);
    socket.emit('balance_update', balance);

    broadcastUserCount(io);

    socket.on('join_world', async () => {
        // Send initial data
        console.log(`Socket ${socket.id} (User: ${userId}) joined world`);
        // Send initial balance
        const currentBalance = await getBalance(userId);
        socket.emit('balance_update', currentBalance);
    });

    socket.on('get_blueprint', async (data: { blueprintId: string }) => {
        const bp = await redisManager.getBlueprint(data.blueprintId);
        if (bp) {
            socket.emit('blueprint_details', bp);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        broadcastUserCount(io);
    });

    // ... (viewport updates)

    socket.on('place_pixel', async (data: { x: number, y: number, color: string }) => {
        const currentUserId = userId;
        // 1. Validate (Simple check)
        if (!data.color || typeof data.x !== 'number' || typeof data.y !== 'number') return;

        // --- BUSINESS RULES VALIDATION ---

        // 1. Cooldown (24 hours) - Bypass for Admins
        const userRole = (socket as any).userRole;
        if (userRole !== 'admin') {
            const lastDraw = await redisManager.getLastDraw(currentUserId);
            const now = Date.now();
            const COOLDOWN_MS = 24 * 60 * 60 * 1000;

            if (lastDraw && (now - lastDraw < COOLDOWN_MS)) {
                socket.emit('error_message', 'COOLDOWN_ACTIVE');
                return;
            }
        }

        const now = Date.now();

        // 2. Fetch current state for cost calculation
        const currentPixel = await redisManager.getPixel(data.x, data.y);

        // 3. Calculate        // Balance Check
        const cost = calculatePixelCost(currentPixel || undefined);
        const balance = await getBalance(currentUserId);

        if (balance < cost) {
            socket.emit('error_message', 'INSUFFICIENT_FUNDS');
            return;
        }

        // Overwrite Protection
        if (currentPixel && currentPixel.ownerId && currentPixel.ownerId !== currentUserId) {
            // Cannot overwrite others
            return;
        }

        // Deduct
        await updateBalance(currentUserId, -cost, socket);
        await redisManager.setLastDraw(currentUserId, now); // Set Cooldown

        // Calculate NEW layer count
        const newLayerCount = (currentPixel?.layerCount || 0) + 1;

        const newPixel: Pixel = {
            x: data.x,
            y: data.y,
            color: data.color,
            ownerId: currentUserId,
            layerCount: newLayerCount
        };

        const chunkId = chunkManager.getChunkId(data.x, data.y);

        // 5. Broadcast immediately
        io.to(chunkId).emit('pixel_update', {
            chunkId,
            pixels: [newPixel]
        });

        // 6. Batch for DB
        pixelBatcher.add(chunkId, newPixel);
    });

    socket.on('place_pixel_batch', async (data: { pixels: { x: number, y: number, color: string }[], description?: string, link?: string }) => {
        const currentUserId = userId;
        if (!Array.isArray(data.pixels) || data.pixels.length === 0) return;

        // --- BUSINESS RULES VALIDATION ---

        // 0. Metadata Validation
        if (data.description && data.description.length > 20) {
            socket.emit('error_message', 'DESCRIPTION_TOO_LONG');
            return;
        }

        // 1. Cooldown (24 hours) - Bypass for Admins
        const userRole = (socket as any).userRole;
        if (userRole !== 'admin') {
            const lastDraw = await redisManager.getLastDraw(currentUserId);
            const now = Date.now();
            const COOLDOWN_MS = 24 * 60 * 60 * 1000;

            if (lastDraw && (now - lastDraw < COOLDOWN_MS)) {
                socket.emit('error_message', 'COOLDOWN_ACTIVE');
                return;
            }
        }

        const now = Date.now();

        // 2. Minimum Size Validation (8x8) - "Validación de Tamaño Mínimo"
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const p of data.pixels) {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        }

        const width = maxX - minX + 1;
        const height = maxY - minY + 1;

        if (width < 8 || height < 8) {
            socket.emit('error_message', 'TOO_SMALL');
            return;
        }

        // 3. Ownership & Cost Calculation
        const chunkUpdates = new Map<string, any[]>();
        let totalCost = 0;

        // Generate Blueprint ID early to link pixels
        const blueprintId = `bp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        for (const p of data.pixels) {
            const currentPixel = await redisManager.getPixel(p.x, p.y);

            // STRICT OWNERSHIP: "Solo el owner_id de un dibujo puede modificarlo"
            if (currentPixel && currentPixel.ownerId && currentPixel.ownerId !== userId) {
                socket.emit('error_message', 'OWNERSHIP_VIOLATION');
                return;
            }

            const cost = calculatePixelCost(currentPixel || undefined);

            totalCost += cost;

            const chunkId = chunkManager.getChunkId(p.x, p.y);
            if (!chunkUpdates.has(chunkId)) chunkUpdates.set(chunkId, []);

            const newPixel = {
                x: p.x,
                y: p.y,
                color: p.color,
                ownerId: userId,
                layerCount: (currentPixel?.layerCount || 0) + 1,
                blueprintId: blueprintId // Link to blueprint
            };
            chunkUpdates.get(chunkId)!.push(newPixel);
        }

        // 4. Griefing Penalty
        const penaltyValue = calculateGriefingPenalty(data.pixels);
        totalCost += penaltyValue;

        // 5. Check Balance
        const balance = await getBalance(currentUserId);
        if (balance < totalCost) {
            socket.emit('error_message', 'INSUFFICIENT_FUNDS_BATCH');
            return;
        }

        // 6. Execution
        await updateBalance(currentUserId, -totalCost, socket);
        await redisManager.setLastDraw(currentUserId, now); // Set Cooldown in Redis

        for (const [chunkId, pixels] of chunkUpdates.entries()) {
            io.to(chunkId).emit('pixel_update', {
                chunkId,
                pixels: pixels
            });

            pixels.forEach(p => pixelBatcher.add(chunkId, p));
        }

        // 7. Save Blueprint (Persistence)
        try {
            const blueprint: Blueprint = {
                id: blueprintId,
                ownerId: currentUserId,
                data: data.pixels,
                createdAt: now,
                integrity: 100,
                status: 'active',
                totalPixels: data.pixels.length,
                damagedPixels: 0,
                description: data.description,
                link: data.link
            };
            await redisManager.saveBlueprint(blueprint);
        } catch (err) {
            console.error('[Blueprint] Failed to save middleware:', err);
        }

        console.log(`[Batch] Processed ${data.pixels.length} pixels for ${userId}. Cost: ${totalCost}`);
    });

    // ... (private instances)

    // ... (private instances)

    // --- Combat System ---

    socket.on('place_bomb', async (data: { x: number, y: number }) => {
        // 1. Validate Cost
        const BOMB_COST = 128; // User requested 128
        const currentBalance = await getBalance(userId);

        if (currentBalance < BOMB_COST) {
            socket.emit('error_message', 'INSUFFICIENT_FUNDS');
            return;
        }

        await updateBalance(userId, -BOMB_COST, io);

        // 2. Define Area (8x8 centered-ish)
        // Top-left: x-3, y-3. Bottom-right: x+4, y+4.
        const startX = data.x - 3;
        const startY = data.y - 3;
        const endX = data.x + 4;
        const endY = data.y + 4;

        const affectedBlueprints = new Set<string>();
        const chunkUpdates = new Map<string, any[]>();
        const burntPixels: { x: number, y: number, color: string, ownerId?: string, layerCount?: number, blueprintId?: string }[] = [];

        // 3. Process Damage
        for (let y = startY; y <= endY; y++) {
            for (let x = startX; x <= endX; x++) {
                const pixel = await redisManager.getPixel(x, y);

                // If pixel exists
                if (pixel) {
                    if (pixel.blueprintId) {
                        affectedBlueprints.add(pixel.blueprintId);
                    }

                    const chunkId = chunkManager.getChunkId(x, y);
                    if (!chunkUpdates.has(chunkId)) chunkUpdates.set(chunkId, []);

                    const burntPixel = {
                        x, y,
                        color: '#222222', // Burnt
                        ownerId: pixel.ownerId, // Ownership persists until Blueprint destruction logic below
                        layerCount: pixel.layerCount,
                        blueprintId: pixel.blueprintId
                    };

                    chunkUpdates.get(chunkId)!.push(burntPixel);
                    burntPixels.push(burntPixel);
                }
            }
        }

        // 4. Update Blueprints & Check Integrity
        for (const bpId of affectedBlueprints) {
            const bp = await redisManager.getBlueprint(bpId);
            if (!bp || bp.status === 'destroyed') continue;

            // Count how many pixels of THIS blueprint were hit
            let hits = 0;
            for (const p of burntPixels) {
                if (p.blueprintId === bpId) hits++;
            }

            if (hits > 0) {
                bp.damagedPixels += hits;
                // Recalculate Integrity
                const damageRatio = bp.damagedPixels / bp.totalPixels;
                bp.integrity = Math.floor((1 - damageRatio) * 100);

                // Visibility Threshold: 50% behavior
                if (damageRatio >= 0.5) {
                    bp.is_link_active = false;
                    bp.status = 'destroyed'; // This moves the destruction logic inside this block

                    // Release Ownership for currently hit pixels
                    // Note: Ideally we'd release ALL, but without an index, we release what we touch.
                    // The user will likely continue bombing or others will claim the rest.
                    for (const p of burntPixels) {
                        if (p.blueprintId === bpId) {
                            delete p.ownerId; // Released
                            delete p.blueprintId; // Unlinked
                        }
                    }
                } else {
                    bp.is_link_active = true; // If damage is less than 50%, ensure link is active
                }

                await redisManager.saveBlueprint(bp);
            }
        }

        // Emit explosion to all clients
        io.emit('explosion', { x: data.x, y: data.y });

        // 5. Apply Pixel Updates
        for (const [chunkId, pixels] of chunkUpdates.entries()) {
            io.to(chunkId).emit('pixel_update', { chunkId, pixels });
            pixels.forEach(p => pixelBatcher.add(chunkId, p));
        }

        console.log(`[Combat] Bomb at ${data.x},${data.y} by ${socket.id}`);
    });

    socket.on('repair_blueprint', async (data: { blueprintId: string }) => {
        const bp = await redisManager.getBlueprint(data.blueprintId);

        // 1. Validation
        if (!bp) {
            socket.emit('error_message', 'BLUEPRINT_NOT_FOUND');
            return;
        }
        if (bp.ownerId !== userId) {
            socket.emit('error_message', 'NOT_YOUR_BLUEPRINT');
            return;
        }
        if (bp.status === 'destroyed') {
            socket.emit('error_message', 'BLUEPRINT_DESTROYED');
            return;
        }
        if (bp.damagedPixels <= 0) {
            socket.emit('error_message', 'NO_DAMAGE_TO_REPAIR');
            return;
        }

        // 2. Cost (1 coin per damaged pixel)
        const cost = bp.damagedPixels; // 1:1 ratio
        const currentBalance = await getBalance(userId);

        if (currentBalance < cost) {
            socket.emit('error_message', 'INSUFFICIENT_FUNDS_REPAIR');
            return;
        }

        await updateBalance(userId, -cost, io);

        // 3. Restore Stats
        bp.damagedPixels = 0;
        bp.integrity = 100;
        await redisManager.saveBlueprint(bp);

        // 4. Restore Pixels (Visual Repair)
        // We iterate through the original blueprint data and attempt to restore colors
        // ONLY if the spot is currently owned by us or empty.
        const chunkUpdates = new Map<string, any[]>();

        for (const p of bp.data) {
            const current = await redisManager.getPixel(p.x, p.y);

            // If we still own it (it's just burnt) OR it's empty/abandoned
            // We generally trust strict ownership. If someone else took it, we can't overwrite.
            const canRestore = !current || !current.ownerId || current.ownerId === socket.id;

            if (canRestore) {
                const chunkId = chunkManager.getChunkId(p.x, p.y);
                if (!chunkUpdates.has(chunkId)) chunkUpdates.set(chunkId, []);

                const restoredPixel = {
                    x: p.x,
                    y: p.y,
                    color: p.color, // Original color
                    ownerId: userId,
                    layerCount: (current?.layerCount || 0) + 1,
                    blueprintId: bp.id
                };
                chunkUpdates.get(chunkId)!.push(restoredPixel);
            }
        }

        // 5. Emit Updates
        for (const [chunkId, pixels] of chunkUpdates.entries()) {
            io.to(chunkId).emit('pixel_update', { chunkId, pixels });
            pixels.forEach(p => pixelBatcher.add(chunkId, p));
        }

        // 6. Notify Client
        socket.emit('blueprint_repaired', { blueprintId: bp.id });
        console.log(`[Repair] User ${socket.id} repaired Blueprint ${bp.id} for ${cost} coins.`);
    });

    // --- Admin Interactions ---

    socket.on('admin_add_coins', (data: { amount: number }) => {
        // In real app: Check admin token
        console.log(`[Admin Request] Adding ${data.amount} to ${userId}`);
        updateBalance(userId, data.amount, socket);
        console.log(`[Admin] Balance updated for ${userId}`);
    });

    socket.on('admin_expand_world', (data: { amountX: number, amountY: number }) => {
        // ... (existing)
        // In real app: Verify admin permissions
        const newBounds = worldStateManager.expandWorld(data.amountX, data.amountY);
        io.emit('world_bounds_update', newBounds);
    });

    socket.on('admin_purge_all', async () => {
        // In real app: Verify admin permissions
        console.log(`[Admin Cataclysm] Purging all drawings...`);

        // 1. Purge Redis
        await redisManager.purgeAllChunks();

        // 2. Notify all clients to clear their states
        io.emit('purge_state');

        console.log(`[Admin Cataclysm] State purged for all users.`);
    });

    socket.on('admin_clear_zone', (data: { x: number, y: number, width: number, height: number }) => {
        // In real app: Verify admin permissions
        console.log(`[Admin] Clearing zone at ${data.x},${data.y} size ${data.width}x${data.height}`);

        // Broadcast "white" pixels (eraser effect)
        // Optimization: Could send a "clear_rect" packet instead of individual pixels
        io.emit('zone_cleared', data);

        // Also assume we need to actually update the DB/Redis here to white/null
        // This logic would interact with RedisManager/PixelBatcher to overwrite range
    });

    socket.on('get_my_blueprints', async () => {
        const blueprints = await redisManager.getUserBlueprints(userId);
        socket.emit('my_blueprints', blueprints);
    });

    // --- Time-Lapse ---

    socket.on('request_history_snapshot', async (data: { timestamp: string }) => {
        const date = new Date(data.timestamp);
        console.log(`[TimeLapse] Fetching state at ${date.toISOString()}`);

        // DB Implementation (Mocked for now due to environment limits)
        /*
        const pixels = await prisma.pixelHistory.findMany({
          where: { createdAt: { lte: date } },
          distinct: ['x', 'y'],
          orderBy: { createdAt: 'desc' }
        });
        */

        // Mock response: Just send back a few random pixels to demonstrate the effect
        const mockHistory = [
            { x: 100, y: 100, color: '#FF0000' },
            { x: 101, y: 101, color: '#00FF00' },
        ];

        socket.emit('history_snapshot', { timestamp: data.timestamp, pixels: mockHistory });
    });

});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`[INIT] Pixel Legacy Server v2 (CORS enabled) running on port ${PORT}`);
});
