/**
 * User Profile Store
 *
 * Persists avatar, nickname & learning context through the `@openmaic/storage`
 * KVStore in the `account` scope: this is the learner's own identity, exactly
 * the data a server-backed deployment is expected to carry across their devices.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LEARNING_CONTEXT_MAX_CHARS, NICKNAME_MAX_CHARS } from '@/lib/firebase/types';

import { createKVPersistStorage, purgeLegacyPersistKey } from '@/lib/store/kv-persist';

/**
 * Bound after the store exists; see `onWriteRefused` for why it is not inlined.
 * The explicit annotation is what breaks the type cycle — inferring this from
 * the store would put the store back in its own definition.
 */
const recovery: { rehydrate?: () => void | Promise<void> } = {};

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
      storage: createKVPersistStorage<UserProfileState>('account', {
        // One recovery attempt when a write is refused because hydration never
        // succeeded — the backend may have come back since. Routed through a
        // variable assigned below rather than naming the store directly: a
        // self-reference here would make the store's own type circular and
        // silently widen every selector to `any`.
        onWriteRefused: () => recovery.rehydrate?.(),
      }),
    },
  ),
);

/** Effective authoring context for path generation (prefers long field). */
export function getEffectiveLearningContext(state: UserProfileState = useUserProfileStore.getState()): string {
  return (state.learningContext || state.bio || '').trim();
}

// Bound after the store exists so the `onWriteRefused` hook above stays free of
// a self-reference (see the comment there).
recovery.rehydrate = () => useUserProfileStore.persist.rehydrate();

// Best-effort, fire-and-forget: drop the pre-cutover raw `localStorage` blob.
// It is never read (this store does not migrate legacy data), so a leftover is
// only garbage. No correctness depends on it.
purgeLegacyPersistKey('user-profile-storage');
