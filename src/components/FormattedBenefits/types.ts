export type AaaError = {
  code: string;
  description: string;
  followupAction?: string;
  possibleResolutions?: string;
  location?: string;
  field?: string;
};

export type BenefitsRelatedEntity = {
  entityIdentifier?: string;
  entityType?: string;
  entityName?: string;
  address?: { address1?: string; city?: string; state?: string; postalCode?: string };
  contactInformation?: {
    name?: string;
    contacts?: { communicationMode?: string; communicationNumber?: string }[];
  };
};

export type Benefit = {
  code: string;
  name: string;
  coverageLevel?: string | null;
  serviceTypes?: string[] | null;
  serviceTypeCodes?: string[] | null;
  inPlanNetworkIndicator?: string | null;
  timeQualifier?: string | null;
  benefitAmount?: string | null;
  benefitPercent?: string | null;
  benefitQuantity?: string | null;
  quantityQualifier?: string | null;
  planCoverage?: string | null;
  insuranceType?: string | null;
  authOrCertIndicator?: string | null;
  additionalInformation?: { description?: string }[];
  benefitsRelatedEntities?: BenefitsRelatedEntity[];
  eligibilityAdditionalInformationList?: {
    industryCode?: string;
    industry?: string;
    codeListQualifierCode?: string;
  }[];
  benefitsDateInformation?: Record<string, unknown>;
  compositeMedicalProcedureIdentifier?: {
    productOrServiceIDQualifier?: string;
    productOrServiceIDQualifierCode?: string;
    procedureCode?: string;
    procedureCodeDescription?: string;
  } | null;
};

export type PlanStatus = {
  statusCode: string;
  status: string;
  planDetails?: string;
  serviceTypeCodes?: string[];
};

export type TransactionMeta = {
  traceId?: string;
  outboundTraceId?: string;
};

export type Person = {
  firstName?: string;
  lastName?: string;
  memberId?: string;
  dateOfBirth?: string;
  gender?: string;
  groupNumber?: string;
  planNumber?: string;
  relationToSubscriber?: string;
  address?: { address1?: string; city?: string; state?: string; postalCode?: string };
};

export type Response = {
  controlNumber?: string;
  planStatus?: PlanStatus[];
  benefitsInformation?: Benefit[];
  planInformation?: {
    planNumber?: string;
    groupNumber?: string;
    groupDescription?: string;
  };
  planDateInformation?: {
    planBegin?: string;
    service?: string;
    eligibility?: string;
  };
  payer?: {
    name?: string;
    payerIdentification?: string;
    aaaErrors?: AaaError[];
  };
  tradingPartnerServiceId?: string;
  errors?: AaaError[];
  subscriber?: Person;
  dependents?: Person[];
  meta?: TransactionMeta;
};

export type ServiceLabel = { code: string | null; name: string };

export type SummaryCard = {
  label: string;
  value: string;
  description: string;
};

export type Filters = {
  entryType?: string;
  coverageLevel?: string;
  service?: string;
  network?: string;
};
