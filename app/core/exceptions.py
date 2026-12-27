import uuid


class ItemNotFound(Exception):
    def __init__(self, item_id: uuid.UUID):
        self.item_id = item_id


class BelowMinimumQuantity(Exception):
    def __init__(self, min_qty: int):
        self.min_qty = min_qty


class AgentTurnLimitExceeded(Exception):
    pass


class InvalidRefreshToken(Exception):
    pass


class NoConfirmableQuote(Exception):
    pass


class OrderAlreadyExists(Exception):
    pass


class QuoteNotPending(Exception):
    pass


class InvalidLineTotals(Exception):
    pass


class MessageTotalMismatch(Exception):
    pass


class MessageNotSent(Exception):
    """The owner's message is not stored as sent. `code` says why."""

    def __init__(self, code: str):
        self.code = code


class BadImportFile(Exception):
    """The whole file is refused. `code` says why."""

    def __init__(self, code: str):
        self.code = code
