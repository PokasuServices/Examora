import Link from "next/link";
import { ClientBrand } from "@/components/common/ClientBrand";

/** TMS `header/HeaderLogo.vue` — logo in the header bar below `lg` (the sidebar shows it on desktop). */
export function HeaderLogo() {
  return (
    <Link href="/dashboard" className="flex justify-center lg:hidden" aria-label="Home">
      <ClientBrand />
    </Link>
  );
}
