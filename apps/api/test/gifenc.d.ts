// Minimal types for the parts of gifenc (https://github.com/mattdesl/gifenc) used by test fixtures.
declare module "gifenc" {
  type Palette = number[][]
  type FrameOptions = { palette?: Palette; delay?: number; repeat?: number }
  type Encoder = {
    writeFrame(index: Uint8Array, width: number, height: number, options?: FrameOptions): void
    finish(): void
    bytes(): Uint8Array
  }
  // The ES module build has this named export; Node's CommonJS build only has `default`.
  export const GIFEncoder: (() => Encoder) | undefined
  const gifenc: { GIFEncoder(): Encoder }
  export default gifenc
}
