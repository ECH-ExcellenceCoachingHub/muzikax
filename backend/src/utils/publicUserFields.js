/**
 * Fields of a user that other people may see.
 *
 * Public endpoints must list what they return instead of removing only the
 * password: a User document also holds the email, Google ID, token version,
 * favorites, playlists, listening history, who they follow and notification
 * settings. Excluding just '-password' sent all of that to anyone who asked.
 */

// A creator's public profile. whatsappContact is shown on purpose: buyers use it to contact beat makers.
const PUBLIC_CREATOR_FIELDS = 'name avatar bio role creatorType genres socials followersCount whatsappContact createdAt';

// Anyone listed next to other people (followers, following, chat user picker)
const PUBLIC_USER_FIELDS = 'name avatar bio role creatorType followersCount';

module.exports = { PUBLIC_CREATOR_FIELDS, PUBLIC_USER_FIELDS };
