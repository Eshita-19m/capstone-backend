const passport = require('passport');
const GitHubStrategy = require('passport-github2').Strategy;
const User = require('../models/User');

// GitHub OAuth is only enabled when credentials are present in .env
if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: process.env.GITHUB_CALLBACK_URL,
        scope: ['user:email'],
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          // 1. Returning GitHub user
          let user = await User.findOne({ githubId: profile.id });

          if (!user) {
            // GitHub may hide the email, so fall back to the noreply address
            const email =
              (profile.emails && profile.emails[0] && profile.emails[0].value) ||
              `${profile.username}@users.noreply.github.com`;

            // 2. Existing local account with the same email -> link it
            user = await User.findOne({ email: email.toLowerCase() });
            if (user) {
              user.githubId = profile.id;
              if (!user.avatar && profile.photos && profile.photos[0]) user.avatar = profile.photos[0].value;
              await user.save();
            } else {
              // 3. Brand-new user
              user = await User.create({
                name: profile.displayName || profile.username,
                email,
                githubId: profile.id,
                avatar: profile.photos && profile.photos[0] ? profile.photos[0].value : '',
              });
            }
          }
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );
} else {
  console.warn('GitHub OAuth disabled: GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET not set');
}

module.exports = passport;
