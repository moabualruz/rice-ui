import { AccessibilityInfo } from 'react-native';

import { watchAccessibilitySetting } from './accessibilitySetting';

afterEach(() => jest.restoreAllMocks());

test.each(['reduceMotionChanged', 'screenReaderChanged'] as const)('a rejected %s read keeps the fallback and listener', async (event) => {
  const read = event === 'reduceMotionChanged' ? 'isReduceMotionEnabled' : 'isScreenReaderEnabled';
  jest.spyOn(AccessibilityInfo, read).mockRejectedValue(new Error('setting unavailable'));
  const remove = jest.fn();
  let notify!: (on: boolean) => void;
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_name: string, listener: typeof notify) => {
    notify = listener;
    return { remove };
  }) as never);
  const update = jest.fn();
  const stop = watchAccessibilitySetting(event, update);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(update).not.toHaveBeenCalled();
  notify(true);
  expect(update).toHaveBeenCalledWith(true);
  stop();
  expect(remove).toHaveBeenCalledTimes(1);
});
