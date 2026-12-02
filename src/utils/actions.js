import * as Haptics from 'expo-haptics';
import { showToast } from '@/components/Toast';
import { apiError } from './apiError';

// Shared by every module (not only attendance, where these began).

export const isAdmin = (user) => ['super_admin', 'admin'].includes(user?.role);

// Runs a mutation with the house feedback: success haptic + toast, or error haptic + toast. Returns the result or null.
export const runAction = async (promise, done, failTitle = "Couldn't save") => {
  try {
    const res = await promise.unwrap();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (done) showToast({ title: done, tone: 'success' });
    return res ?? true;
  } catch (e) {
    if (__DEV__) console.warn('[runAction]', failTitle, JSON.stringify(e));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    showToast({ title: failTitle, message: apiError(e).message, tone: 'error' });
    return null;
  }
};
