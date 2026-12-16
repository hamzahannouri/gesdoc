import { useId } from 'react';
import type { SVGAttributes } from 'react';

/** GesDoc symbol: the doctor cut out of a ringed agenda page. Takes the text color (currentColor). */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    const mask = useId();

    return (
        <svg
            viewBox="0 0 48 48"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            {...props}
        >
            <mask id={mask}>
                <rect width="48" height="48" fill="#fff" />
                <circle cx="24" cy="21.5" r="6" fill="#000" />
                <path
                    d="M12.5 41V37.5C12.5 32.5 17.6 29.5 24 29.5S35.5 32.5 35.5 37.5V41Z"
                    fill="#000"
                />
                <path
                    d="M20.5 29.6V32.2A3.5 3.5 0 0 0 27.5 32.2V29.6"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2"
                    strokeLinecap="round"
                />
                <circle cx="24" cy="38" r="1.6" fill="#fff" />
            </mask>
            <g mask={`url(#${mask})`} fill="currentColor">
                <rect x="3" y="8" width="42" height="37" rx="9" />
                <rect x="12" y="3" width="5.5" height="10" rx="2.75" />
                <rect x="30.5" y="3" width="5.5" height="10" rx="2.75" />
            </g>
        </svg>
    );
}
