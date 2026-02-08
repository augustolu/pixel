import { Pixel } from './types';

/**
 * Calculates the cost to place a pixel based on the "Hardening Law".
 * 
 * Rules:
 * 1. Base cost is 1 coin.
 * 2. Cost increases by 1 for each previous layer (layerCount).
 * 
 * @param pixel The target pixel state (before placement)
 * @returns The cost in coins
 */
export function calculatePixelCost(pixel: Pixel | undefined): number {
    // Hardening Law Removed as per request.
    // Cost is always 1 Coin.
    return 1;
}

/**
 * Calculates a penalty for "griefing".
 * Includes:
 * 1. Sparsity Penalty: Discourages scattered drawings with low density (Strict).
 * 2. Linear/Low-Effort Penalty: Discourages long lines, large Xs, and scribbles.
 *    Uses pixel-to-span ratio to detect "empty" bounding boxes.
 */
export function calculateGriefingPenalty(pixels: { x: number, y: number }[]): number {
    if (pixels.length < 2) return 0;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const p of pixels) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const span = Math.max(width, height);
    // Avoid division by zero for single points (though length check handles this)
    const effectiveSpan = Math.max(span, 1);

    // 1. Sparsity Penalty (Slightly relaxed for very small drawings)
    let sparsityPenalty = 0;
    if (pixels.length >= 20) {
        const allowedSpanForBasicSparsity = pixels.length * 4; // Relaxed from 3 to 4
        const sparsityExcess = Math.max(0, effectiveSpan - allowedSpanForBasicSparsity);
        sparsityPenalty = Math.floor(sparsityExcess * 2);
    }

    // 2. Linear / Low Density Penalty
    // We look at how many pixels exist relative to the maximum dimension (span).
    // A solid line has a ratio of ~1.0.
    // An "X" shape has a ratio of ~2.0.
    // A box outline has a ratio of ~4.0.
    // Filled shapes have high ratios.

    let densityPenalty = 0;
    const ratio = pixels.length / effectiveSpan;

    // Only apply to "significant" sizes to avoid punishing small detail work
    if (effectiveSpan > 40) {
        if (ratio < 1.2) {
            // Extremely linear (Line, slight curve)
            // Severe penalty: 10 coins per unit of length
            densityPenalty = effectiveSpan * 10;
        } else if (ratio < 2.2) {
            // Low density (X shape, large loose circle, sparse scribble)
            // Moderate penalty: 2 coins per unit of length
            densityPenalty = effectiveSpan * 2;
        }
    }

    // 3. Large Scale Penalty (Distance overhead)
    // Punish filling the ONLY if it is also sparse-ish? 
    // No, huge things should cost more generally, but we give a discount for density.
    const sizeExcess = Math.max(0, effectiveSpan - 200); // Trigger at 200px
    const rawSizePenalty = sizeExcess * 10;

    // Forgiveness: Every pixel "pays for" 10 extra distance units
    const densityDiscount = pixels.length * 10;
    const finalSizePenalty = Math.max(0, rawSizePenalty - densityDiscount);

    const totalPenalty = Math.floor(sparsityPenalty + densityPenalty + finalSizePenalty);
    return totalPenalty;
}
