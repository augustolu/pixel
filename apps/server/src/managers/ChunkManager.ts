import { Chunk, Pixel } from '@pixel/shared';

export class ChunkManager {
    private chunks: Map<string, Chunk> = new Map();

    constructor() { }

    // "100_200" -> Chunk at x=100, y=200
    getChunkId(x: number, y: number): string {
        return `${x}_${y}`;
    }

    getChunk(id: string): Chunk | undefined {
        return this.chunks.get(id);
    }

    createChunk(id: string): Chunk {
        const newChunk: Chunk = { id, pixels: [] };
        this.chunks.set(id, newChunk);
        return newChunk;
    }

    // Get chunks visible to a user at (x, y) with radius R
    getVisibleChunks(centerX: number, centerY: number, radius: number): string[] {
        const chunkIds: string[] = [];
        const startX = Math.floor((centerX - radius) / 32);
        const endX = Math.floor((centerX + radius) / 32);
        const startY = Math.floor((centerY - radius) / 32);
        const endY = Math.floor((centerY + radius) / 32);

        for (let x = startX; x <= endX; x++) {
            for (let y = startY; y <= endY; y++) {
                chunkIds.push(this.getChunkId(x, y));
            }
        }
        return chunkIds;
    }
}
