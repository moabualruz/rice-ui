import { vi } from 'vitest';

const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')?.get;
const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')?.get;
const getBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
const rect = (width: number, height: number) => ({
  x: 0,
  y: 0,
  top: 0,
  right: width,
  bottom: height,
  left: 0,
  width,
  height,
  toJSON: () => ({ x: 0, y: 0, width, height }),
}) as DOMRect;

export function mockVirtualListDimensions(testId: string, rowHeight: (index: number) => number = () => 36) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.testid === testId) return 360;
    if (this.tagName === 'LI') return rowHeight(Number(this.dataset.index));
    return offsetHeight?.call(this) ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.dataset.testid === testId ? 360 : (clientHeight?.call(this) ?? 0);
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.testid === testId) return rect(600, 360);
    if (this.tagName === 'LI') return rect(600, rowHeight(Number(this.dataset.index)));
    return getBoundingClientRect.call(this);
  });
}
