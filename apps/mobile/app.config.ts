import { type ConfigContext, type ExpoConfig } from "expo/config";

type AppVariant = "development" | "preview" | "production";

const variants: Record<
  AppVariant,
  { name: string; androidPackage: string; scheme: string }
> = {
  development: {
    name: "Washing Centre Dev",
    androidPackage: "com.strngelabs.washingcentre.dev",
    scheme: "washingcentre-dev",
  },
  preview: {
    name: "Washing Centre Preview",
    androidPackage: "com.strngelabs.washingcentre.preview",
    scheme: "washingcentre-preview",
  },
  production: {
    name: "Washing Centre Manager",
    androidPackage: "com.strngelabs.washingcentre",
    scheme: "washingcentre",
  },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const requestedVariant = process.env.APP_VARIANT ?? "development";

  if (!Object.hasOwn(variants, requestedVariant)) {
    throw new Error(
      `Invalid APP_VARIANT "${requestedVariant}". Choose development, preview, or production.`,
    );
  }

  const variant = requestedVariant as AppVariant;
  const identity = variants[variant];

  return {
    ...config,
    name: identity.name,
    slug: "washing-centre-manager",
    scheme: identity.scheme,
    android: {
      ...config.android,
      package: identity.androidPackage,
    },
    extra: {
      ...config.extra,
      appVariant: variant,
    },
  };
};
