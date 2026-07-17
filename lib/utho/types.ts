export type RepoAnalysis = {
  language: string;
  framework: string | null;
  hasDockerfile: boolean;
  hasDockerCompose: boolean;
  rootFiles: string[];
  dockerfilePreview: string | null;
  /** Last EXPOSE port from Dockerfile, if any */
  detectedAppPort: number | null;
};

export type UthoPlan = {
  id: string;
  slug: string;
  cpu: string;
  ram: string;
  disk: string;
  price: number;
};

export type UthoDeployParams = {
  hostname: string;
  dcslug?: string;
  image?: string;
  planid?: string;
  plan?: UthoPlan;
  billingcycle?: string;
  diskSizeGb?: number;
};

export type UthoDeployPayload = {
  dcslug: string;
  image: string;
  planid: string;
  billingcycle: string;
  enable_publicip: string;
  auth: string;
  firewall: string;
  disksize?: string;
  cloud: Array<{ hostname: string }>;
};

export type UthoDeployResult = {
  cloudId: string;
  hostname: string;
  planId: string;
  diskSizeGb: number;
  ip?: string | null;
  raw: unknown;
};

export type UthoCloudDetail = {
  id: string;
  hostname?: string;
  status?: string;
  ip?: string;
  raw: unknown;
};
