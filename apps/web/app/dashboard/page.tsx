import { listProducts } from "@/features/products/product-repository";
import { getCreditWallet } from "@/features/billing/credit-wallet-repository";
import { CreateStudio } from "./create-studio";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [productResult, creditResult] = await Promise.all([
    listProducts(),
    getCreditWallet()
  ]);

  return (
    <CreateStudio
      products={productResult.products}
      demoMode={productResult.dataSource === "memory"}
      initialWallet={creditResult.wallet}
    />
  );
}
