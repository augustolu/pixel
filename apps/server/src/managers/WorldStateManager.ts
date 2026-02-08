export class WorldStateManager {
    private width: number = 2000;
    private height: number = 2000;

    constructor() { }

    getWorldBounds() {
        return { width: this.width, height: this.height };
    }

    expandWorld(amountX: number, amountY: number) {
        this.width += amountX;
        this.height += amountY;
        console.log(`[WorldStateManager] World expanded to ${this.width}x${this.height}`);
        return this.getWorldBounds();
    }
}
