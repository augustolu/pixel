import { Pixel } from '@pixel/shared';
import { RedisManager } from './RedisManager';

export class PixelBatcher {
    private buffer: Map<string, Pixel[]> = new Map();
    private readonly BATCH_INTERVAL_MS = 500;
    private redisManager: RedisManager;

    constructor(redisManager: RedisManager) {
        this.redisManager = redisManager;
        // Start the flush loop
        setInterval(() => this.flush(), this.BATCH_INTERVAL_MS);
    }

    add(chunkId: string, pixel: Pixel) {
        if (!this.buffer.has(chunkId)) {
            this.buffer.set(chunkId, []);
        }
        this.buffer.get(chunkId)?.push(pixel);
    }

    private async flush() {
        if (this.buffer.size === 0) return;

        let totalPixels = 0;

        for (const [chunkId, pixels] of this.buffer.entries()) {
            totalPixels += pixels.length;

            // Parse chunkId to get coordinates
            // chunkId is "x_y"
            const [xStr, yStr] = chunkId.split('_');
            const chunkX = parseInt(xStr);
            const chunkY = parseInt(yStr);

            // Write each pixel to Redis
            for (const pixel of pixels) {
                // RedisManager handles the key generation
                await this.redisManager.setPixel(chunkX, chunkY, pixel);
            }
        }

        console.log(`[PixelBatcher] Flushed ${totalPixels} pixels across ${this.buffer.size} chunks to Redis.`);

        // Clear buffer
        this.buffer.clear();
    }
}
