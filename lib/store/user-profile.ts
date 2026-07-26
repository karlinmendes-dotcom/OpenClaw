/**
 * User Profile Store
 * Persists avatar, nickname & learning context to localStorage.
 * When Firebase is enabled, learningContext is also synced to Firestore via API.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LEARNING_CONTEXT_MAX_CHARS, NICKNAME_MAX_CHARS } from '@/lib/firebase/types';

/** Predefined avatar options */
export const AVATAR_OPTIONS = [
  '/avatars/user.png',
  '/avatars/teacher-2.png',
  '/avatars/assist-2.png',
  '/avatars/clown-2.png',
  '/avatars/curious-2.png',
  '/avatars/note-taker-2.png',
  '/avatars/thinker-2.png',
] as const;

export interface UserProfileState {
  /** Local avatar path or data-URL (for custom uploads) */
  avatar: string;
  nickname: string;
  /**
   * @deprecated Prefer `learningContext`. Kept for localStorage migration.
   */
  bio: string;
  /** Long-form learning context used for path personalization. */
  learningContext: string;
  setAvatar: (avatar: string) => void;
  setNickname: (nickname: string) => void;
  /** @deprecated Prefer setLearningContext */
  setBio: (bio: string) => void;
  setLearningContext: (text: string) => void;
}

export const useUserProfileStore = create<UserProfileState>()(
  persist(
    (set) => ({
      avatar: AVATAR_OPTIONS[0],
      nickname: '',
      bio: '',
      learningContext: '',
      setAvatar: (avatar) => set({ avatar }),
      setNickname: (nickname) => set({ nickname: nickname.slice(0, NICKNAME_MAX_CHARS) }),
      setBio: (bio) =>
        set({
          bio,
          learningContext: bio.slice(0, LEARNING_CONTEXT_MAX_CHARS),
        }),
      setLearningContext: (text) =>
        set({
          learningContext: text.slice(0, LEARNING_CONTEXT_MAX_CHARS),
          bio: text.slice(0, 200),
        }),
    }),
    {
      name: 'user-profile-storage',
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<UserProfileState>;
        const learningContext =
          (typeof p.learningContext === 'string' && p.learningContext) ||
          (typeof p.bio === 'string' ? p.bio : '') ||
          current.learningContext;
        return {
          ...current,
          ...p,
          learningContext,
          bio: typeof p.bio === 'string' ? p.bio : learningContext.slice(0, 200),
        };
      },
    },
  ),
);

/** Effective learning context for generation / intake (prefers long field). */
export function getEffectiveLearningContext(state: UserProfileState = useUserProfileStore.getState()): string {
  return (state.learningContext || state.bio || '').trim();
}
