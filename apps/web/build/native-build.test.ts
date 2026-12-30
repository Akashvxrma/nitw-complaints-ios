import { describe, expect, it } from 'vitest';
import { checkNativeEnv } from './native-build.ts';

describe('app build settings', () => {
  it('needs an API address, over https unless it is a debug build', () => {
    expect(() => checkNativeEnv({})).toThrow('needs VITE_API_URL');
    expect(() => checkNativeEnv({ VITE_API_URL: 'http://10.0.2.2:8787' })).toThrow('https');
    expect(() => checkNativeEnv({ VITE_API_URL: 'http://10.0.2.2:8787', VITE_DEV_SIGN_IN: 'true' })).not.toThrow();
    expect(() => checkNativeEnv({ VITE_API_URL: 'https://api.example.org' })).not.toThrow();
    expect(() => checkNativeEnv({ VITE_API_URL: 'https://api.example.org', VITE_DEV_SIGN_IN: 'true' })).toThrow('sample accounts');
  });
});
