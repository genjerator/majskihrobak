import { Accounts } from 'meteor/accounts-base';
import { Meteor } from 'meteor/meteor';
import { sanitizeName } from '../api/rooms/roomRules.ts';

/**
 * Guest accounts (until real accounts in Phase 5): the client logs in with just a name and
 * gets a normal Meteor user plus a resume token. Meteor stores the token in localStorage
 * and logs back in automatically on reload or reconnect, so `this.userId` works in every
 * method and publication and identity survives page reloads.
 */
interface GuestLoginOptions {
  guest?: { name?: unknown };
}

// Meteor 3 accepts async login handlers; @types/meteor (2.x) still types them as sync.
const guestLoginHandler = async (options: GuestLoginOptions) => {
  if (!options || typeof options.guest !== 'object' || options.guest === null) return undefined;
  const name = sanitizeName(String(options.guest.name ?? '')) ?? 'Guest';
  const userId = await Meteor.users.insertAsync({
    createdAt: new Date(),
    profile: { name },
    guest: true,
  } as unknown as Meteor.User);
  return { userId };
};

Accounts.registerLoginHandler(
  'guest',
  guestLoginHandler as unknown as Parameters<typeof Accounts.registerLoginHandler>[1],
);

// Clients may not edit user documents directly (by default Meteor lets users edit their
// own `profile`). Names change only through the `players.setName` method.
Meteor.users.deny({
  insert: () => true,
  update: () => true,
  remove: () => true,
});
