import Redis from 'ioredis';
import { Pixel, Blueprint } from '@pixel/shared';

export class RedisManager {
    private redis: Redis;

    constructor() {
        // Default to localhost:6379 for now
        this.redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

        this.redis.on('error', (err) => {
            console.error('Redis Error:', err);
        });

        this.redis.on('connect', () => {
            console.log('Connected to Redis');
        });
    }

    // Key: chunk:X:Y
    private getChunkKey(x: number, y: number): string {
        return `chunk:${x}:${y}`;
    }

    /**
     * Stores a pixel in the chunk hash.
     * Field: "localX_localY"
     * Value: "color;owner;layer;blueprintId"
     */
    async setPixel(chunkX: number, chunkY: number, pixel: Pixel) {
        const key = this.getChunkKey(chunkX, chunkY);
        const localX = ((pixel.x % 32) + 32) % 32;
        const localY = ((pixel.y % 32) + 32) % 32;

        const field = `${localX}_${localY}`;
        const value = `${pixel.color};${pixel.ownerId || ''};${pixel.layerCount || 1};${pixel.blueprintId || ''}`;

        await this.redis.hset(key, field, value);
    }

    /**
     * Retrieves a single pixel's state.
     */
    async getPixel(x: number, y: number): Promise<Pixel | null> {
        const chunkX = Math.floor(x / 32);
        const chunkY = Math.floor(y / 32);
        const key = this.getChunkKey(chunkX, chunkY);

        const localX = ((x % 32) + 32) % 32;
        const localY = ((y % 32) + 32) % 32;
        const field = `${localX}_${localY}`;

        const value = await this.redis.hget(key, field);
        if (!value) return null;

        const [color, ownerId, layerCountStr, blueprintId] = value.split(';');
        return {
            x,
            y,
            color,
            ownerId: ownerId || undefined,
            layerCount: parseInt(layerCountStr) || 1,
            blueprintId: blueprintId || undefined
        };
    }

    /**
     * Retrieves all pixels for a chunk.
     */
    async getChunkPixels(chunkX: number, chunkY: number): Promise<Pixel[]> {
        const key = this.getChunkKey(chunkX, chunkY);
        const data = await this.redis.hgetall(key);

        const pixels: Pixel[] = [];

        for (const [field, value] of Object.entries(data)) {
            const [localXStr, localYStr] = field.split('_');
            const [color, ownerId, layerCountStr, blueprintId] = value.split(';');

            const localX = parseInt(localXStr);
            const localY = parseInt(localYStr);

            // Reconstruct absolute coordinates
            // This requires knowing the chunk base.
            // Abstracting: chunkX * 32 + localX
            const x = chunkX * 32 + localX;
            const y = chunkY * 32 + localY;

            pixels.push({
                x,
                y,
                color,
                ownerId: ownerId || undefined,
                layerCount: parseInt(layerCountStr) || 1,
                blueprintId: blueprintId || undefined
            });
        }

        return pixels;
    }

    /**
     * Purges all pixel data from Redis.
     */
    async purgeAllChunks() {
        const keys = await this.redis.keys('chunk:*');
        if (keys.length > 0) {
            await this.redis.del(...keys);
            console.log(`[RedisManager] Purged ${keys.length} chunk keys.`);
        }

        // Also purge blueprints (optional, but good for cleanliness)
        const bpKeys = await this.redis.keys('blueprint:*');
        if (bpKeys.length > 0) await this.redis.del(...bpKeys);
        const userBpKeys = await this.redis.keys('user:*:blueprints');
        if (userBpKeys.length > 0) await this.redis.del(...userBpKeys);
    }

    /**
     * Retrieves a single blueprint by ID.
     */
    async getBlueprint(id: string): Promise<Blueprint | null> {
        const key = `blueprint:${id}`;
        const data = await this.redis.get(key);
        if (!data) return null;
        return JSON.parse(data);
    }

    /**
     * Saves a blueprint (drawing snapshot) for a user.
     */
    async saveBlueprint(blueprint: Blueprint) {
        const key = `blueprint:${blueprint.id}`;
        await this.redis.set(key, JSON.stringify(blueprint));
        // Add ID to user's set
        await this.redis.sadd(`user:${blueprint.ownerId}:blueprints`, blueprint.id);
        console.log(`[RedisManager] Saved blueprint ${blueprint.id} for ${blueprint.ownerId}`);
    }

    /**
     * Retrieves all blueprints for a user.
     */
    async getUserBlueprints(ownerId: string): Promise<Blueprint[]> {
        const ids = await this.redis.smembers(`user:${ownerId}:blueprints`);
        if (ids.length === 0) return [];

        const keys = ids.map(id => `blueprint:${id}`);
        // mget returns (string | null)[]
        const results = await this.redis.mget(keys);

        return results
            .filter(r => r !== null)
            .map(r => JSON.parse(r as string));
    }
    /**
     * Sets the last drawing timestamp for a user (by IP or ID).
     */
    async setLastDraw(userId: string, timestamp: number) {
        const key = `user:${userId}:last_draw_v2`;
        await this.redis.set(key, timestamp.toString());
    }

    /**
     * Gets the last drawing timestamp.
     */
    async getLastDraw(userId: string): Promise<number | null> {
        const key = `user:${userId}:last_draw_v2`;
        const data = await this.redis.get(key);
        if (!data) return null;
        return parseInt(data);
    }
}
