import { PaymentTermsEnum } from '@common/enums';

export interface PublicCustomerContract {
  id: string;
  contractNumber: string;
  isActive: boolean;
  createdAt: Date;
}

export interface PublicCustomer {
  id: string;
  companyName: string;
  tin: string;
  sapId: string | null;
  contactPerson: string | null;
  phone: string;
  paymentTerms: PaymentTermsEnum;
  discountPercent: string;
  contracts?: PublicCustomerContract[];
  createdAt: Date;
  updatedAt: Date;
}
