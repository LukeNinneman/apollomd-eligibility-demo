export type ScenarioGroup = "subscriber" | "dependent" | "dental" | "error";

type JsonObject = Record<string, unknown>;

export type Provider = {
  organizationName?: string;
  firstName?: string;
  lastName?: string;
  npi: string;
};

export type Subscriber = {
  firstName?: string;
  lastName: string;
  dateOfBirth?: string;
  memberId?: string;
  ssn?: string;
};

export type Dependent = { firstName: string; lastName: string; dateOfBirth: string };

export type EligibilityRequest = {
  controlNumber?: string;
  tradingPartnerServiceId: string;
  provider: Provider;
  subscriber: Subscriber;
  dependents?: Dependent[];
  encounter: { serviceTypeCodes: string[] };
};

export type Scenario = {
  id: string;
  label: string;
  group: ScenarioGroup;
  payer: string;
  request: EligibilityRequest;
};

const responseLoaders: Record<string, () => Promise<JsonObject>> = {
  aetna: () => import("./aetna-mock-request-1.json").then((m) => m.default as JsonObject),
  ambetter: () => import("./ambetter-mock-request-1.json").then((m) => m.default as JsonObject),
  cigna: () => import("./cigna-mock-request-1.json").then((m) => m.default as JsonObject),
  humana: () => import("./humana-mock-request-1.json").then((m) => m.default as JsonObject),
  kaiser: () => import("./kaiser-permanente-mock-request-1.json").then((m) => m.default as JsonObject),
  cms: () => import("./cms-mock-request-1.json").then((m) => m.default as JsonObject),
  uhc: () => import("./uhc-mock-request-1.json").then((m) => m.default as JsonObject),
  "aetna-dependent": () => import("./aetna-dependent.json").then((m) => m.default as JsonObject),
  "anthem-dependent": () => import("./anthem-dependent.json").then((m) => m.default as JsonObject),
  "bcbstx-dependent": () => import("./bcbstx-dependent.json").then((m) => m.default as JsonObject),
  "cigna-dependent": () => import("./cigna-dependent.json").then((m) => m.default as JsonObject),
  "oscar-dependent": () => import("./oscar-dependent.json").then((m) => m.default as JsonObject),
  "uhc-dependent": () => import("./uhc-dependent.json").then((m) => m.default as JsonObject),
  "ameritas-dental": () => import("./ameritas-dental.json").then((m) => m.default as JsonObject),
  "bcbsca-dental": () => import("./bcbsca-dental.json").then((m) => m.default as JsonObject),
  "cigna-dental": () => import("./cigna-dental.json").then((m) => m.default as JsonObject),
  "metlife-dental": () => import("./metlife-dental.json").then((m) => m.default as JsonObject),
  "uhc-dental": () => import("./uhc-dental.json").then((m) => m.default as JsonObject),
  "aaa-42": () => import("./aaa42.json").then((m) => m.default as JsonObject),
  "aaa-43": () => import("./aaa43.json").then((m) => m.default as JsonObject),
  "aaa-72": () => import("./aaa72.json").then((m) => m.default as JsonObject),
  "aaa-73": () => import("./aaa73.json").then((m) => m.default as JsonObject),
  "aaa-75": () => import("./aaa75.json").then((m) => m.default as JsonObject),
  "aaa-79": () => import("./aaa79.json").then((m) => m.default as JsonObject),
};

export function loadResponse(id: string): Promise<JsonObject> {
  const loader = responseLoaders[id];
  if (!loader) throw new Error(`No response loader for scenario "${id}"`);
  return loader();
}

const DEFAULT_PROVIDER: Provider = { organizationName: "Provider Name", npi: "1999999984" };
const ERROR_PROVIDER: Provider = { organizationName: "Medical Provider", npi: "1999999984" };
const UHC_PAYER_ID = "87726";

type ScenarioInput = {
  id: string;
  label: string;
  payer: string;
  payerId: string;
  subscriber: Subscriber;
  provider?: Provider;
  dependents?: Dependent[];
  controlNumber?: string;
};

type ErrorInput = Omit<ScenarioInput, "provider" | "payer" | "payerId">;

const medical = (group: "subscriber" | "dependent", input: ScenarioInput): Scenario => ({
  id: input.id,
  label: input.label,
  group,
  payer: input.payer,
  request: {
    ...(input.controlNumber && { controlNumber: input.controlNumber }),
    tradingPartnerServiceId: input.payerId,
    provider: input.provider ?? DEFAULT_PROVIDER,
    subscriber: input.subscriber,
    ...(input.dependents && { dependents: input.dependents }),
    encounter: { serviceTypeCodes: ["30"] },
  },
});

const dental = (input: ScenarioInput): Scenario => ({
  id: input.id,
  label: input.label,
  group: "dental",
  payer: input.payer,
  request: {
    tradingPartnerServiceId: input.payerId,
    provider: input.provider ?? DEFAULT_PROVIDER,
    subscriber: input.subscriber,
    encounter: { serviceTypeCodes: ["35"] },
  },
});

const aaaError = (input: ErrorInput): Scenario => ({
  id: input.id,
  label: input.label,
  group: "error",
  payer: "UnitedHealthcare",
  request: {
    tradingPartnerServiceId: UHC_PAYER_ID,
    provider: ERROR_PROVIDER,
    subscriber: input.subscriber,
    encounter: { serviceTypeCodes: ["30"] },
  },
});

export const scenarios: Scenario[] = [
  medical("subscriber", {
    id: "aetna",
    label: "Aetna",
    payer: "Aetna",
    payerId: "60054",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "20040404", memberId: "AETNA12345" },
  }),
  medical("subscriber", {
    id: "ambetter",
    label: "Ambetter",
    payer: "Ambetter",
    payerId: "68069",
    subscriber: { firstName: "John", lastName: "Doe", dateOfBirth: "19940404", memberId: "AMBETTER123" },
  }),
  medical("subscriber", {
    id: "cigna",
    label: "Cigna",
    payer: "Cigna",
    payerId: "62308",
    controlNumber: "123456789",
    subscriber: { firstName: "James", lastName: "Jones", dateOfBirth: "19910202", memberId: "23456789100" },
  }),
  medical("subscriber", {
    id: "humana",
    label: "Humana",
    payer: "Humana",
    payerId: "61101",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "19750505", memberId: "HUMANA123" },
  }),
  medical("subscriber", {
    id: "kaiser",
    label: "Kaiser",
    payer: "Kaiser Permanente",
    payerId: "KSRCN",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "20020202", memberId: "KAISER123456" },
  }),
  medical("subscriber", {
    id: "cms",
    label: "CMS",
    payer: "CMS / Medicare",
    payerId: "CMS",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "19550505", memberId: "CMS12345678" },
  }),
  medical("subscriber", {
    id: "uhc",
    label: "UHC",
    payer: "UnitedHealthcare",
    payerId: UHC_PAYER_ID,
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "19710101", memberId: "UHC123456" },
  }),

  medical("dependent", {
    id: "aetna-dependent",
    label: "Aetna",
    payer: "Aetna",
    payerId: "60054",
    subscriber: { firstName: "John", lastName: "Doe", memberId: "AETNA9wcSu" },
    dependents: [{ firstName: "Jordan", lastName: "Doe", dateOfBirth: "20010714" }],
  }),
  medical("dependent", {
    id: "anthem-dependent",
    label: "Anthem BCBS CA",
    payer: "Anthem BCBS CA",
    payerId: "040",
    subscriber: { firstName: "Jane", lastName: "Doe", memberId: "CGMBCBSCA123" },
    dependents: [{ firstName: "John", lastName: "Doe", dateOfBirth: "19750101" }],
  }),
  medical("dependent", {
    id: "bcbstx-dependent",
    label: "BCBS TX",
    payer: "BCBS TX",
    payerId: "G84980",
    subscriber: { firstName: "John", lastName: "Doe", memberId: "A2CBCBSTX123" },
    dependents: [{ firstName: "Jane", lastName: "Doe", dateOfBirth: "20150101" }],
  }),
  medical("dependent", {
    id: "cigna-dependent",
    label: "Cigna",
    payer: "Cigna",
    payerId: "62308",
    subscriber: { firstName: "John", lastName: "Doe", memberId: "CIGNAJTUxNm" },
    dependents: [{ firstName: "Jordan", lastName: "Doe", dateOfBirth: "20150920" }],
  }),
  medical("dependent", {
    id: "oscar-dependent",
    label: "Oscar Health",
    payer: "Oscar Health",
    payerId: "OSCAR",
    subscriber: { firstName: "John", lastName: "Doe", memberId: "OSCAR123456" },
    dependents: [{ firstName: "Jane", lastName: "Doe", dateOfBirth: "20010101" }],
  }),
  medical("dependent", {
    id: "uhc-dependent",
    label: "UHC",
    payer: "UnitedHealthcare",
    payerId: UHC_PAYER_ID,
    subscriber: { firstName: "John", lastName: "Doe", memberId: "UHC202649" },
    dependents: [{ firstName: "Jane", lastName: "Doe", dateOfBirth: "19521121" }],
  }),

  dental({
    id: "ameritas-dental",
    label: "Ameritas",
    payer: "Ameritas",
    payerId: "AMTAS00425",
    provider: { firstName: "Plaque", lastName: "Penguin", npi: "1999999984" },
    subscriber: { firstName: "Falcon", lastName: "Dent", dateOfBirth: "19850607", memberId: "007007007" },
  }),
  dental({
    id: "bcbsca-dental",
    label: "BCBS CA",
    payer: "Anthem BCBS CA",
    payerId: "84103",
    provider: { organizationName: "One", npi: "1999999984" },
    subscriber: { firstName: "Aardvark", lastName: "Dent", dateOfBirth: "19701212", memberId: "AFK987654321" },
  }),
  dental({
    id: "cigna-dental",
    label: "Cigna",
    payer: "Cigna",
    payerId: "62308",
    provider: { organizationName: "One", npi: "1999999984" },
    subscriber: { firstName: "Jaguar", lastName: "Dent", dateOfBirth: "19960505", memberId: "U3141592653" },
  }),
  dental({
    id: "metlife-dental",
    label: "MetLife",
    payer: "MetLife",
    payerId: "10134",
    provider: { organizationName: "One", npi: "1999999984" },
    subscriber: { firstName: "Elephant", lastName: "Dent", dateOfBirth: "19840229", memberId: "88877788" },
  }),
  dental({
    id: "uhc-dental",
    label: "UHC",
    payer: "UnitedHealthcare",
    payerId: "52133",
    provider: { organizationName: "One", npi: "1999999984" },
    subscriber: { firstName: "Beaver", lastName: "Dent", dateOfBirth: "19690628", memberId: "404404404" },
  }),

  aaaError({
    id: "aaa-42",
    label: "AAA-42",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "20010101", memberId: "UHCAAA42" },
  }),
  aaaError({
    id: "aaa-43",
    label: "AAA-43",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "19700101", memberId: "UHCAAA43" },
  }),
  aaaError({
    id: "aaa-72",
    label: "AAA-72",
    subscriber: { firstName: "John", lastName: "Doe", dateOfBirth: "19900101", memberId: "UHCAAA72" },
  }),
  aaaError({
    id: "aaa-73",
    label: "AAA-73",
    subscriber: { firstName: "John", lastName: "Doe", dateOfBirth: "19900101", memberId: "UHCAAA73" },
  }),
  aaaError({
    id: "aaa-75",
    label: "AAA-75",
    subscriber: { firstName: "Jane", lastName: "Doe", dateOfBirth: "19900101", memberId: "UHCAAA75" },
  }),
  aaaError({
    id: "aaa-79",
    label: "AAA-79",
    subscriber: { firstName: "John", lastName: "Doe", dateOfBirth: "19700101", memberId: "UHCAAA79" },
  }),
];

export const scenariosByGroup: Record<ScenarioGroup, Scenario[]> = {
  subscriber: scenarios.filter((s) => s.group === "subscriber"),
  dependent: scenarios.filter((s) => s.group === "dependent"),
  dental: scenarios.filter((s) => s.group === "dental"),
  error: scenarios.filter((s) => s.group === "error"),
};

export const stcNames: Record<string, string> = {
  "30": "Health benefit plan coverage",
  "35": "Dental care",
};
