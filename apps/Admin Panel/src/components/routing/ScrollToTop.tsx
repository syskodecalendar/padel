import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Reset window scroll on route change (login and other full-page routes). */
export function ScrollToTop() {
  const { pathname, search } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname, search]);

  return null;
}
