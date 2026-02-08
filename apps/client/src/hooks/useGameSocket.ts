import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Pixel } from '@pixel/shared';

const SERVER_URL = 'http://localhost:3001';

export const useGameSocket = () => {
    const socketRef = useRef<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [pixels, setPixels] = useState<Map<string, Pixel>>(new Map());
    const [balance, setBalance] = useState(0);
    const [userCount, setUserCount] = useState(1);
    const [socketId, setSocketId] = useState<string | null>(null);
    const [blueprintsCache, setBlueprintsCache] = useState<Map<string, any>>(new Map());
    const [myBlueprints, setMyBlueprints] = useState<any[]>([]);
    const [user, setUser] = useState<any | null>(null);

    const login = (token: string, userData: any) => {
        localStorage.setItem('pixel_auth_token', token);
        localStorage.setItem('pixel_user_data', JSON.stringify(userData));
        setUser(userData);
        // Reconnect with new token
        if (socketRef.current) socketRef.current.disconnect();
        initSocket(token);
    };

    const logout = () => {
        localStorage.removeItem('pixel_auth_token');
        localStorage.removeItem('pixel_user_data');
        setUser(null);
        if (socketRef.current) socketRef.current.disconnect();
    };

    const initSocket = (token: string) => {
        socketRef.current = io(SERVER_URL, {
            transports: ['websocket'],
            auth: { token }
        });

        const socket = socketRef.current;

        socket.on('connect', () => {
            console.log('Connected to Game Server');
            setIsConnected(true);
            setSocketId(socket.id || null);
            socket.emit('join_world');
        });

        socket.on('disconnect', () => {
            console.log('Disconnected from Game Server');
            setIsConnected(false);
            setSocketId(null);
        });

        socket.on('user_count_update', (count: number) => {
            setUserCount(count);
        });

        socket.on('pixel_update', (data: { chunkId: string, pixels: Pixel[] }) => {
            setPixels(prev => {
                const newMap = new Map(prev);
                data.pixels.forEach(p => {
                    newMap.set(`${p.x}_${p.y}`, p);
                });
                return newMap;
            });
        });

        socket.on('balance_update', (newBalance: number) => {
            setBalance(newBalance);
        });

        socket.on('blueprint_details', (bp: any) => {
            setBlueprintsCache(prev => {
                const next = new Map(prev);
                next.set(bp.id, bp);
                return next;
            });
        });

        socket.on('my_blueprints', (bps: any[]) => {
            setMyBlueprints(bps);
            setBlueprintsCache(prev => {
                const next = new Map(prev);
                bps.forEach(bp => next.set(bp.id, bp));
                return next;
            });
        });

        socket.on('purge_state', () => {
            console.log('RESETTING WORLD STATE (Admin Purge)');
            setPixels(new Map());
        });

        socket.on('error_message', (msg: string) => {
            console.error('SERVER ERROR:', msg);
        });
    };

    useEffect(() => {
        const token = localStorage.getItem('pixel_auth_token');
        const userData = localStorage.getItem('pixel_user_data');

        if (token && userData) {
            setUser(JSON.parse(userData));
            initSocket(token);
        }

        return () => {
            if (socketRef.current) socketRef.current.disconnect();
        };
    }, []);

    const placePixel = useCallback((x: number, y: number, color: string) => {
        if (!socketRef.current) return;
        if (balance <= 0) return;

        setPixels(prev => {
            const newMap = new Map(prev);
            newMap.set(`${x}_${y}`, { x, y, color, ownerId: socketId || 'me', layerCount: (prev.get(`${x}_${y}`)?.layerCount || 0) + 1 });
            return newMap;
        });

        const currentPixel = pixels.get(`${x}_${y}`);
        const cost = (currentPixel?.layerCount || 0) + 1;
        setBalance(prev => Math.max(0, prev - cost));

        socketRef.current.emit('place_pixel', { x, y, color });
    }, [balance, pixels, socketId]);

    const placePixelsBatch = useCallback((pixelsToBatch: { x: number, y: number, color: string }[], penalty: number = 0, metadata?: { description?: string, link?: string }) => {
        if (!socketRef.current || pixelsToBatch.length === 0) return;

        let estimatedCost = penalty;
        pixelsToBatch.forEach(p => {
            const current = pixels.get(`${p.x}_${p.y}`);
            estimatedCost += (current?.layerCount || 0) + 1;
        });

        setPixels(prev => {
            const next = new Map(prev);
            pixelsToBatch.forEach(p => {
                const current = prev.get(`${p.x}_${p.y}`);
                next.set(`${p.x}_${p.y}`, {
                    x: p.x,
                    y: p.y,
                    color: p.color,
                    ownerId: socketId || 'me',
                    layerCount: (current?.layerCount || 0) + 1
                });
            });
            return next;
        });

        console.log(`[useGameSocket] Batch Submit | Pixels: ${pixelsToBatch.length} | Penalty: ${penalty} | Total Est: ${estimatedCost}`);
        setBalance(prev => Math.max(0, prev - estimatedCost));

        // Send metadata with the batch
        socketRef.current.emit('place_pixel_batch', { pixels: pixelsToBatch, ...metadata });
    }, [pixels, socketId]);

    const placeBomb = useCallback((x: number, y: number) => {
        if (!socketRef.current) return;
        socketRef.current.emit('place_bomb', { x, y });
    }, []);

    const repairBlueprint = useCallback((blueprintId: string) => {
        if (!socketRef.current) return;
        socketRef.current.emit('repair_blueprint', { blueprintId });
    }, []);

    const fetchMyBlueprints = useCallback(() => {
        if (!socketRef.current) return;
        socketRef.current.emit('get_my_blueprints');
    }, []);

    const fetchBlueprint = useCallback((blueprintId: string) => {
        if (!socketRef.current) return;
        socketRef.current.emit('get_blueprint', { blueprintId });
    }, []);

    const updateViewport = useCallback((x: number, y: number, radius: number) => {
        if (!socketRef.current) return;
        socketRef.current.emit('update_viewport', { x, y, radius });
    }, []);

    const adminAddCoins = useCallback((amount: number) => {
        if (!socketRef.current) return;
        socketRef.current.emit('admin_add_coins', { amount });
    }, []);


    const adminPurgeAll = useCallback(() => {
        if (!socketRef.current) return;
        socketRef.current.emit('admin_purge_all');
    }, []);

    return {
        isConnected,
        user,
        login,
        logout,
        socket: socketRef.current,
        pixels,
        balance,
        placePixel,
        placePixelsBatch,
        placeBomb,
        repairBlueprint,
        fetchMyBlueprints,
        fetchBlueprint,
        blueprintsCache,
        myBlueprints,
        updateViewport,
        adminAddCoins,
        adminPurgeAll,
        userCount,
        socketId
    };
};
