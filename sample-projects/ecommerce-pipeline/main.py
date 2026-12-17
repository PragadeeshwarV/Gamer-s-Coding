from inventory import check_stock, reserve_items
from pricing import apply_discount, calculate_subtotal


def process_checkout(cart_items, promo_code):
    """Run stock check, calculate totals, and reserve inventory."""
    if not check_stock(cart_items):
        return {"status": "failed", "reason": "Out of stock"}

    subtotal = calculate_subtotal(cart_items)
    final_total = apply_discount(subtotal, promo_code)
    reserve_items(cart_items)
    return {"status": "confirmed", "total": final_total}


if __name__ == "__main__":
    sample_cart = [
        {"sku": "BOOK-1", "price": 20, "qty": 2},
        {"sku": "PEN-4", "price": 5, "qty": 3},
    ]
    print(process_checkout(sample_cart, "STUDENT10"))
