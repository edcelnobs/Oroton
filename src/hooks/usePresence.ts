import { useEffect } from 'react';
import { userService } from '../services/userService';

export function usePresence(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;

    // Set online
    userService.setPresence(userId, true);

    const handleVisibilityChange = () => {
      userService.setPresence(userId, document.visibilityState === 'visible');
    };

    const handleBeforeUnload = () => {
      // Note: this might not always fire perfectly on mobile browsers
      userService.setPresence(userId, false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      userService.setPresence(userId, false);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [userId]);
}
