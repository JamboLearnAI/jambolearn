import { SITE } from '../config'

const ICONS = {
  x: ['X', 'M18.2 2.5h3.4l-7.4 8.5 8.7 11.5h-6.8l-5.3-7-6.1 7H1.200l7.900-9.100L.800 2.500h7l4.800 6.400 5.600-6.400Zm-1.200 18h1.900L6.900 4.400H4.900L17 20.500Z'],
  github: ['GitHub', 'M12 1.300a11 11 0 0 0-3.480 21.440c.55.100.75-.240.75-.530v-1.860c-3.060.660-3.700-1.480-3.700-1.480-.5-1.270-1.220-1.610-1.220-1.610-1-.680.080-.670.080-.670 1.100.080 1.690 1.130 1.690 1.130.980 1.680 2.570 1.200 3.200.910.100-.710.380-1.190.700-1.470-2.450-.280-5.020-1.220-5.020-5.440 0-1.200.430-2.180 1.130-2.950-.110-.280-.490-1.400.110-2.910 0 0 .920-.300 3.020 1.120a10.500 10.500 0 0 1 5.500 0c2.100-1.420 3.020-1.120 3.020-1.120.600 1.510.220 2.630.110 2.910.700.770 1.130 1.750 1.130 2.950 0 4.230-2.580 5.160-5.030 5.430.400.340.750 1.010.750 2.040v3.030c0 .290.200.640.760.530A11 11 0 0 0 12 1.300Z'],
} as const
/** The project's own pages, as small icons beside the token button. An empty address shows nothing. */
export const HeadLinks = () => <>{(Object.keys(ICONS) as (keyof typeof ICONS)[]).filter(k => SITE.links[k]).map(k => <a key={k} className="hlink" href={SITE.links[k]} target="_blank" rel="noreferrer" aria-label={`JamboLearn on ${ICONS[k][0]}`} title={ICONS[k][0]}><svg viewBox="0 0 24 24" width={17} height={17} fill="currentColor" aria-hidden="true"><path d={ICONS[k][1]} /></svg></a>)}</>
