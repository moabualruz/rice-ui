// Headless authoring editors: one document owner per model kind. Web and native renderers and host gestures dispatch
// the same validated transactions; hosts inject storage, save, simulation and governance through ports. No React,
// DOM or React Native import. The canonical model, its validators and the authoring artifact come from
// @moabualruz/rice-flow-model (a peer dependency).
export * as decision from './decision/index.js';
export { DecisionEditor } from './decision/index.js';
export { NATIVE_TABLET_SHORTEST_SIDE, type NativeDeviceClass, nativeDeviceClass } from './shared/device-class.js';
export * from './workflow/index.js';
