import unittest
from models import OrderAmount, Ticket
from ticket_approval import requires_director_approval
from budget_ledger import deduct_department_budget
from invoice_export import format_invoice_amount
from audit_log import is_high_value_audit


class MainFlowTest(unittest.TestCase):
    def setUp(self) -> None:
        self.ticket = Ticket(
            ticket_id="FD-2026-0001",
            title="云服务器年度续费工单",
            amount=OrderAmount(cents=6800_00, currency="CNY"),
        )

    def test_director_approval_threshold(self) -> None:
        self.assertTrue(requires_director_approval(self.ticket))

    def test_budget_deduction(self) -> None:
        self.assertEqual(deduct_department_budget(1_000_000, self.ticket), 320_000)

    def test_invoice_export_format(self) -> None:
        self.assertEqual(format_invoice_amount(self.ticket), "CNY 6800.00")

    def test_audit_flag(self) -> None:
        self.assertFalse(is_high_value_audit(self.ticket))


if __name__ == "__main__":
    unittest.main(verbosity=2)
