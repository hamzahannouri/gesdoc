import AppLogoIcon from '@/components/app-logo-icon';

export default function AppLogo() {
    return (
        <>
            <AppLogoIcon className="size-8 shrink-0 text-sidebar-primary" />
            <span className="ms-1 truncate text-lg leading-none font-bold tracking-tight text-sidebar-primary">GesDoc</span>
        </>
    );
}
