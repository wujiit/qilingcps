export interface EnvCheckItem {
  key: string;
  name: string;
  passed: boolean;
  current: string;
  required: string;
  message?: string;
  fixCommand?: string;
}

export interface DbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
}

export interface AdminConfig {
  username: string;
  password: string;
  email?: string;
}

export interface InstallPayload {
  db: DbConfig;
  admin: AdminConfig;
  storage?: {
    type: 'local' | 'aliyun_oss' | 'tencent_cos';
  };
  llm?: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
  };
}
