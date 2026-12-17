STOCK = {
    "BOOK-1": 12,
    "PEN-4": 50,
}


def check_stock(cart_items):
    """Verify every requested item has enough stock available."""
    for item in cart_items:
        available = STOCK.get(item["sku"], 0)
        if available < item["qty"]:
            return False
    return True


def reserve_items(cart_items):
    """Deduct purchased quantities from the in-memory inventory map."""
    for item in cart_items:
        sku = item["sku"]
        STOCK[sku] = STOCK.get(sku, 0) - item["qty"]
