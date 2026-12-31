export type CanonicalArch = 'x64' | 'x86' | 'arm64' | 'arm32';

export interface ClientSystem {
  platform: string | null;
  arch: CanonicalArch | null;
  apple: boolean;
  osLabel: string;
}

interface OsMatch {
  platform: string | null;
  apple: boolean;
  label: string;
}

const OS_MATCHERS: Array<{ pattern: RegExp; match: OsMatch }> = [
  { pattern: /android/i, match: { platform: 'android', apple: false, label: 'Android' } },
  { pattern: /ios|iphone|ipad|ipod/i, match: { platform: null, apple: true, label: 'iOS' } },
  { pattern: /windows/i, match: { platform: 'windows', apple: false, label: 'Windows' } },
  {
    pattern: /mac ?os|macos|mac os x|macintosh/i,
    match: { platform: null, apple: true, label: 'macOS' },
  },
  { pattern: /chrome ?os|cros/i, match: { platform: null, apple: false, label: 'ChromeOS' } },
  { pattern: /linux|x11/i, match: { platform: 'linux', apple: false, label: 'Linux' } },
];

function matchOs(value: string): OsMatch | null {
  if (!value) return null;
  return OS_MATCHERS.find((entry) => entry.pattern.test(value))?.match ?? null;
}

function fromHints(architecture?: string, bitness?: string): CanonicalArch | null {
  const arch = (architecture ?? '').toLowerCase();
  const bits = (bitness ?? '').toLowerCase();
  if (arch === 'arm') return bits === '32' ? 'arm32' : 'arm64';
  if (arch === 'x86') return bits === '32' ? 'x86' : 'x64';
  return null;
}

function fromUaParser(cpuArch: string | undefined): CanonicalArch | null {
  switch ((cpuArch ?? '').toLowerCase()) {
    case 'arm64':
      return 'arm64';
    case 'armhf':
    case 'arm':
      return 'arm32';
    case 'ia32':
      return 'x86';
    // "amd64" from UA regexes is unreliable: desktop user agents are frozen
    // to x86_64/Win64 even on ARM64 machines. Use Client Hints or WebGL instead.
    default:
      return null;
  }
}

function archFromUa(): CanonicalArch | null {
  // Only trust explicit ARM or 32-bit x86 tokens in user agents.
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.platform ?? '').toLowerCase();
  const tokens = `${ua} ${platform}`;
  if (/\b(aarch64|arm64|armv8l?|armv9)\b/.test(tokens)) return 'arm64';
  if (/\b(armv7|armeabi|arm)\b/.test(tokens)) return 'arm32';
  if (/\b(i[3-6]86)\b/.test(tokens)) return 'x86';
  return null;
}

function archFromWebgl(isFirefox: boolean): CanonicalArch | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;

    // Standard RENDERER parameter (0x1F01): Firefox exposes the unmasked renderer
    // through it and deprecates WEBGL_debug_renderer_info.
    const generic = (value: string) =>
      !value || /^(webkit webgl|mozilla|webgl)$/i.test(value.trim());
    let renderer = String(gl.getParameter(0x1f01) ?? '');
    if (generic(renderer) && !isFirefox) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? renderer);
      }
    }

    const value = renderer.toLowerCase();
    if (!value) return null;
    if (
      /apple m\d|apple gpu|apple silicon|qualcomm|adreno|mali|immortalis|powervr|videocore|broadcom|raspberry|xclipse|tegra/.test(
        value,
      )
    ) {
      return 'arm64';
    }
    if (/intel|amd|radeon|nvidia|geforce/.test(value)) return 'x64';
  } catch {
    // WebGL unavailable
  }
  return null;
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
    getHighEntropyValues?: (hints: string[]) => Promise<{
      architecture?: string;
      bitness?: string;
      platform?: string;
      mobile?: boolean;
    }>;
  };
}

/**
 * Detects the visitor's OS and CPU architecture client-side.
 * UAParser.js handles OS/browser parsing and Client Hints; a WebGL GPU
 * heuristic covers browsers whose user agent is frozen to x86_64 on ARM64.
 */
export async function detectClientSystem(): Promise<ClientSystem> {
  let uaOs = '';
  let uaCpu = '';
  let uaString = navigator.userAgent;
  let isFirefox = /firefox\//i.test(navigator.userAgent);

  try {
    const { UAParser } = await import('ua-parser-js');
    const parser = new UAParser();
    let result = parser.getResult();
    try {
      const withHints = await Promise.race([
        Promise.resolve(result.withClientHints()),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
      ]);
      if (withHints) result = withHints;
    } catch {
      // Client Hints unavailable: keep the UA-only result
    }
    uaOs = result.os?.name ?? '';
    uaCpu = result.cpu?.architecture ?? '';
    uaString = result.ua ?? navigator.userAgent;
    const browserName = result.browser?.name ?? '';
    const engineName = result.engine?.name ?? '';
    isFirefox =
      /firefox|fxios/i.test(browserName) ||
      /gecko/i.test(engineName) ||
      /firefox\//i.test(uaString);
  } catch {
    // UAParser failed to load: fall back to raw UA parsing below
  }

  let hintsPlatform = '';
  let hintsArch: CanonicalArch | null = null;
  const nav = navigator as NavigatorWithUAData;

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const hints = await Promise.race([
        nav.userAgentData.getHighEntropyValues(['architecture', 'bitness', 'platform', 'mobile']),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 700)),
      ]);
      if (hints) {
        hintsPlatform = hints.platform ?? nav.userAgentData.platform ?? '';
        hintsArch = fromHints(hints.architecture, hints.bitness);
      }
    } catch {
      // keep other fallbacks
    }
  }
  if (!hintsPlatform) hintsPlatform = nav.userAgentData?.platform ?? '';

  const osMatch =
    matchOs(uaOs) ??
    matchOs(uaString) ??
    matchOs(hintsPlatform) ??
    matchOs(navigator.platform ?? '');

  const platform = osMatch?.platform ?? null;
  const apple = osMatch?.apple ?? false;
  const osLabel = osMatch?.label ?? 'Unknown';

  let arch: CanonicalArch | null =
    hintsArch ?? fromUaParser(uaCpu) ?? archFromUa() ?? archFromWebgl(isFirefox);
  if (!arch && platform === 'android') arch = 'arm64';

  return { platform, arch, apple, osLabel };
}
