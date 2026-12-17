def calculate_subtotal(cart_items):
    """Sum price * quantity for every line item in the cart."""
    total = 0
    for item in cart_items:
        total = total + item["price"] * item["qty"]
    return total


def apply_discount(subtotal, promo_code):
    """Apply percentage discount when a valid promo code is supplied."""
    if promo_code == "STUDENT10":
        return subtotal * 0.9
    if promo_code == "WELCOME20":
        return subtotal * 0.8
    return subtotal
