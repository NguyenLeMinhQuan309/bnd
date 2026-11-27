import { Redirect } from "expo-router";
import { useAuth } from "@/src/hooks/useAuth";

export default function SellerIndex() {
  const { user } = useAuth();
  const hasCreatePermission =
    user?.permissions?.includes("order.create") ?? false;

  return (
    <Redirect
      href={
        hasCreatePermission ? "/seller/OrderPlacement" : "/seller/Orderlist"
      }
    />
  );
}
