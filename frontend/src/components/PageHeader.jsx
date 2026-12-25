import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export default function PageHeader({ breadcrumbs = [], subtitle, actions }) {
    if (!breadcrumbs.length && !subtitle && !actions) return null;

    return (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
                {breadcrumbs.length > 0 && (
                    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                        {breadcrumbs.map((crumb, index) => {
                            const isLast = index === breadcrumbs.length - 1;
                            return (
                                <span key={crumb.label} className="flex items-center gap-1">
                                    {index > 0 && (
                                        <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                                    )}
                                    {isLast || !crumb.path ? (
                                        <span className="font-semibold text-[#0F294A] dark:text-white">
                                            {crumb.label}
                                        </span>
                                    ) : (
                                        <Link
                                            to={crumb.path}
                                            className="transition-colors hover:text-[#1D5BB8] hover:underline dark:hover:text-[#60A5FA]"
                                        >
                                            {crumb.label}
                                        </Link>
                                    )}
                                </span>
                            );
                        })}
                    </nav>
                )}
                {subtitle && (
                    <p className="mt-1 text-sm text-[#475569] dark:text-[#95ACD4]">
                        {subtitle}
                    </p>
                )}
            </div>

            {actions && (
                <div className="flex flex-wrap items-center gap-2">{actions}</div>
            )}
        </div>
    );
}