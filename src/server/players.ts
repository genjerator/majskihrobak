import { Meteor } from 'meteor/meteor';
import { ONLINE_LIMIT, PlayerPublication } from '../api/players/online.ts';

/** Who is connected right now (names only), for the lobby. */
Meteor.publish(PlayerPublication.online, function () {
  if (!this.userId) return this.ready();
  return Meteor.users.find(
    { 'status.online': true },
    { fields: { 'profile.name': 1, 'status.online': 1 }, limit: ONLINE_LIMIT },
  );
});
