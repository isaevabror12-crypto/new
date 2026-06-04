import { Customer } from './entities';
import { PublicCustomer, PublicCustomerContract } from '@common/interfaces';

export function toPublicCustomer(customer: Customer): PublicCustomer {
  const base: PublicCustomer = {
    id: customer.id,
    companyName: customer.companyName,
    tin: customer.tin,
    sapId: customer.sapId,
    contactPerson: customer.contactPerson,
    phone: customer.phone,
    paymentTerms: customer.paymentTerms,
    discountPercent: customer.discountPercent,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };

  if (customer.contracts) {
    const contracts: PublicCustomerContract[] = [...customer.contracts]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((c) => ({
        id: c.id,
        contractNumber: c.contractNumber,
        isActive: c.isActive,
        createdAt: c.createdAt,
      }));
    base.contracts = contracts;
  }

  return base;
}
