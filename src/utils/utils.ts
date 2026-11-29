const isIosUserAgent = (): boolean => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent;

  if (/iPad|iPhone|iPod/.test(ua)) {
    return true;
  }

  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
};

const isAndroidUserAgent = (): boolean => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  return /Android/.test(navigator.userAgent);
};

export const checkPlatform = (): 'ios' | 'android' | undefined => {
  if (isIosUserAgent()) {
    return 'ios';
  }

  if (isAndroidUserAgent()) {
    return 'android';
  }

  return undefined;
};
