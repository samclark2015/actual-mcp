import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';

// Mock the @actual-app/api module
vi.mock('@actual-app/api', () => ({
  default: {
    init: vi.fn(),
    getBudgets: vi.fn(),
    downloadBudget: vi.fn(),
    shutdown: vi.fn(),
  },
}));

vi.mock('fs');

import api from '@actual-app/api';

describe('initActualApi - Authentication', () => {
  const originalEnv = process.env;
  let initActualApi: () => Promise<void>;
  let shutdownActualApi: () => Promise<void>;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Reset process.env before each test
    process.env = { ...originalEnv };
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(api.getBudgets).mockResolvedValue([
      { id: 'budget-1', name: 'Test Budget', cloudFileId: 'cloud-1' },
    ]);
    vi.mocked(api.downloadBudget).mockResolvedValue(undefined);
    vi.mocked(api.init).mockResolvedValue(undefined);

    // Reset module state by re-importing
    vi.resetModules();
    const module = await import('./actual-api.js');
    initActualApi = module.initActualApi;
    shutdownActualApi = module.shutdownActualApi;
  });

  afterEach(async () => {
    process.env = originalEnv;
    // Clean up module state
    try {
      await shutdownActualApi();
    } catch {
      // Ignore errors during cleanup
    }
  });

  it('should authenticate with password when ACTUAL_PASSWORD is set', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/data';
    process.env.ACTUAL_SERVER_URL = 'https://test-server.com';
    process.env.ACTUAL_PASSWORD = 'test-password';

    await initActualApi();

    expect(api.init).toHaveBeenCalledWith({
      dataDir: '/test/data',
      serverURL: 'https://test-server.com',
      password: 'test-password',
    });
  });

  it('should authenticate with session token when ACTUAL_SESSION_TOKEN is set', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/data';
    process.env.ACTUAL_SERVER_URL = 'https://test-server.com';
    process.env.ACTUAL_SESSION_TOKEN = 'test-session-token-uuid';

    await initActualApi();

    expect(api.init).toHaveBeenCalledWith({
      dataDir: '/test/data',
      serverURL: 'https://test-server.com',
      sessionToken: 'test-session-token-uuid',
    });
  });

  it('should prioritize session token over password when both are set', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/data';
    process.env.ACTUAL_SERVER_URL = 'https://test-server.com';
    process.env.ACTUAL_SESSION_TOKEN = 'test-session-token-uuid';
    process.env.ACTUAL_PASSWORD = 'test-password';

    await initActualApi();

    expect(api.init).toHaveBeenCalledWith({
      dataDir: '/test/data',
      serverURL: 'https://test-server.com',
      sessionToken: 'test-session-token-uuid',
    });
  });

  it('should work with local data directory only (no authentication)', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/data';
    delete process.env.ACTUAL_SERVER_URL;
    delete process.env.ACTUAL_PASSWORD;
    delete process.env.ACTUAL_SESSION_TOKEN;

    await initActualApi();

    expect(api.init).toHaveBeenCalledWith({
      dataDir: '/test/data',
      serverURL: undefined,
    });
  });

  it('should handle authentication failures', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/data';
    process.env.ACTUAL_SERVER_URL = 'https://test-server.com';
    process.env.ACTUAL_SESSION_TOKEN = 'invalid-token';

    vi.mocked(api.init).mockRejectedValue(new Error('Authentication failed'));

    await expect(initActualApi()).rejects.toThrow('Authentication failed');
  });

  it('should create data directory if it does not exist', async () => {
    process.env.ACTUAL_DATA_DIR = '/test/new-data';
    process.env.ACTUAL_SESSION_TOKEN = 'test-token';
    vi.mocked(fs.existsSync).mockReturnValue(false);
    vi.mocked(fs.mkdirSync).mockReturnValue(undefined);

    await initActualApi();

    expect(fs.mkdirSync).toHaveBeenCalledWith('/test/new-data', { recursive: true });
  });
});
