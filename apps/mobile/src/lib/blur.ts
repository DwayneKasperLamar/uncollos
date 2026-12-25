// What the glass nav blurs. On Android a blur needs to be told which view is behind it (Expo SDK 58: BlurTargetView); the tab
// screens are wrapped in one, and its handle is shared here so the floating menu can find it.
import { createContext, useContext, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;
export const BlurTarget = createContext<BlurTargetRef | null>(null);
export const useBlurTarget = () => useContext(BlurTarget);
