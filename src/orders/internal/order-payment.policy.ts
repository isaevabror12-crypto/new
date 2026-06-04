import { Injectable } from '@nestjs/common';

import { PaymentTypeEnum, UserRole } from '@common/enums';

@Injectable()
export class OrderPaymentPolicy {
  isBankPayment(paymentType: PaymentTypeEnum): boolean {
    return (
      paymentType === PaymentTypeEnum.BANK_PREPAYMENT ||
      paymentType === PaymentTypeEnum.BANK_POST_PAYMENT
    );
  }

  resolveMarkPaidRoles(paymentType: PaymentTypeEnum): UserRole[] {
    if (this.isBankPayment(paymentType)) {
      return [UserRole.ADMIN, UserRole.ACCOUNTANT];
    }
    return [
      UserRole.ADMIN,
      UserRole.SALES_MANAGER,
      UserRole.STORE_MANAGER,
      UserRole.SCM,
      UserRole.ACCOUNTANT,
    ];
  }
}
