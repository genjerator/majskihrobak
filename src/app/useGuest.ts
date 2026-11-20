import { Accounts } from 'meteor/accounts-base';
import { Meteor } from 'meteor/meteor';
import { useTracker } from 'meteor/react-meteor-data';
import { useEffect } from 'react';

export interface Guest {
  userId: string | null;
  name: string;
  /** True while connecting / logging in for the first time. */
  pending: boolean;
}

let loginRequested = false;

function randomGuestName(): string {
  return `Guest ${Math.floor(1000 + Math.random() * 9000)}`;
}

/** Creates a guest account. Meteor keeps the resume token, so this happens once per browser. */
function loginAsGuest(): void {
  if (loginRequested) return;
  loginRequested = true;
  Accounts.callLoginMethod({
    methodArguments: [{ guest: { name: randomGuestName() } }],
    userCallback: (error?: unknown) => {
      loginRequested = false;
      if (error) console.error('Guest login failed', error);
    },
  });
}

/**
 * The current guest identity. Logs in automatically: Meteor first tries to resume a
 * stored session; only if there is none is a new guest created.
 */
export function useGuest(): Guest {
  const { userId, loggingIn, name } = useTracker(() => {
    const profile = Meteor.user()?.profile as { name?: string } | undefined;
    return {
      userId: Meteor.userId(),
      loggingIn: Meteor.loggingIn(),
      name: profile?.name ?? '',
    };
  });

  useEffect(() => {
    if (!userId && !loggingIn) loginAsGuest();
  }, [userId, loggingIn]);

  return { userId, name, pending: !userId };
}
