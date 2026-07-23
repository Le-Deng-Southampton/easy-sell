import { listProducts } from "@/features/products/product-repository";
import { CreateStudio } from "./create-studio";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const productResult = await listProducts();

  return <CreateStudio products={productResult.products} />;
}
