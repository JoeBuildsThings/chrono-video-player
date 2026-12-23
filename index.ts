// Must stay the first import: installs the JS crash handlers before any app module is
// evaluated, so errors thrown while App and the stores load are recorded too.
import './src/crash/setup';

import { createElement } from 'react';
import { registerRootComponent } from 'expo';

import App from './App';
import { CrashRoot } from './src/crash/CrashRoot';

function Root() {
  return createElement(CrashRoot, null, createElement(App));
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Root);
