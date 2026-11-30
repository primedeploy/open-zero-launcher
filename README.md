# Open Zero Launcher
A minimal Android launcher app built with React Native and Expo.

## Motivations
The goal is simple: pure focus. I hate distracting interfaces and slow animations. A smartphone should be a tool, not a toy. While there are similar launchers, I value privacy. This is a 100% open-source, free, and ad-free launcher designed for speed and security.

## Help us
Pull requests are welcome. You will be fully credited for your contributions.

## Documentation Index

### Configuration Files
- [app.json](./app.json) - Expo app configuration.
- [eas.json](./eas.json) - EAS build configuration.
- [jest.config.js](./jest.config.js) - Jest testing configuration.
- [package.json](./package.json) - Dependencies and scripts.
- [tsconfig.json](./tsconfig.json) - TypeScript configuration.

### Testing
- Unit tests are located in `_tests/` folder.
- Run `yarn lint` before `yarn test`.

### Build and Development
- Run `yarn start` to start the development server.
- Run `yarn android` to build for Android.
- Run `yarn test` to run unit tests.
- Use EAS for production builds: `eas build --platform android`.

## Features
- Minimalist home screen with up to 10 favorite apps.
- Full app list with alphabetical sorting.
- App locking functionality.
- Notification badges.
- Weather for a city you search for, or for your approximate location on request (location is read once, only when you tap "Use my current location").
- Customizable app hiding.
- Widgets page: swipe left on the home screen to add Android widgets from your installed apps.
- Over-the-air updates, and a Play Store prompt when a newer store build exists.

## Updates
On launch, outside development, the app downloads a published Expo update and reloads. After that reload, or after the phone boots, it asks Google Play once. When the store has a newer build, a dialog offers to open the listing. Cancel hides the dialog until the next boot. A failed Play check waits for the next boot instead of asking again in the same session.

`app.json` sets `updates.checkAutomatically` to `ON_ERROR_RECOVERY`, so Expo does not run a second check on startup. A push to `main` runs `yarn lint`, then `yarn test` on `_tests`. The update is published with `eas update --auto` only after both pass.

## Architecture
- **Framework**: Expo with React Native.
- **Routing**: Expo Router.
- **State Management**: Zustand.
- **Database**: SQLite via Expo SQLite.
- **Styling**: React Native components with dark theme.

## Contributing
Please send us a pull request
