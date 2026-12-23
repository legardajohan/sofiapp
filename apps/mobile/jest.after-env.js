// MOB-06: `findBy*` waits up to 5 s. Under `turbo run test` every package runs at once and the first
// render of a screen with FlashList and a Modal can take more than RNTL's 1 s default.
import { configure } from '@testing-library/react-native';

configure({ asyncUtilTimeout: 5000 });
