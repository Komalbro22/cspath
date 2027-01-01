-- PR 3 (PROPOSED — DO NOT APPLY UNTIL USER APPROVES THE EFFORT-HOURS TABLE)
-- Replaces the uniform effort_hours = 3 placeholder across all 269 published chapters
-- with realistic per-chapter hours based on ICSI paper targets, part mark splits,
-- and topic complexity. Values remain editable in /admin.
--
-- Safe & idempotent: updates effort_hours by chapter UUID only.

begin;

-- CSEET — Paper 1: Business Communication
update public.chapters set effort_hours = 7.5 where id = 'e07d6c68-6ac4-4ee6-bce7-432f2c8dea29'; -- Essentials of Good English
update public.chapters set effort_hours = 7.5 where id = 'd9395257-b91a-48a3-ab9c-524517387b15'; -- Communication
update public.chapters set effort_hours = 7.5 where id = '20c15b99-6e0b-42b5-abbc-d7b712356241'; -- Business Correspondence
update public.chapters set effort_hours = 6.0 where id = '3e2a43cd-0dd2-4e61-8053-5e2429e6c822'; -- Common Business Terminologies
-- CSEET — Paper 2: Fundamentals of Accounting
update public.chapters set effort_hours = 5.0 where id = 'ee871632-cc2b-460f-a720-59ec7e32150c'; -- Basic Concepts and Principles of Accounting
update public.chapters set effort_hours = 5.0 where id = '6c7ebfc4-c02f-46f1-bb79-1751fa88c236'; -- Accounting Process
update public.chapters set effort_hours = 5.0 where id = '6f6489b1-290d-42ef-92d2-b8481d460105'; -- Bank Reconciliation Statement
update public.chapters set effort_hours = 6.5 where id = 'f0f95041-f331-46bb-989c-07ca1f2ef0cf'; -- Depreciation and Amortization
update public.chapters set effort_hours = 6.5 where id = 'b5292f0c-ee6f-440e-97e2-054e28cbf760'; -- Preparation of Final Accounts for Sole Proprietorship
update public.chapters set effort_hours = 6.5 where id = 'eefdc6b2-d89b-45e0-955f-c8dfab917525'; -- Partnership and LLP Accounts
update public.chapters set effort_hours = 4.0 where id = '395c1bbd-4d3d-474f-83a7-a82db13e0d44'; -- Introduction to Company Accounts
update public.chapters set effort_hours = 5.0 where id = '63e94292-c09e-4bc9-af16-704a694d3c9a'; -- Accounting for Non-Profit Organizations
-- CSEET — Paper 3: Economic and Business Environment
update public.chapters set effort_hours = 3.5 where id = 'e8bf9530-4ba1-4a64-bfda-73c7c50996aa'; -- Basics of Demand and Supply and Forms of Market Competition
update public.chapters set effort_hours = 4.0 where id = '092d762f-ed09-430d-a94d-079e0502005a'; -- National Income Accounting and Related Concepts
update public.chapters set effort_hours = 4.0 where id = '9137c8f0-866a-438a-b3f9-08101fc1ccd7'; -- Indian Union Budget
update public.chapters set effort_hours = 4.0 where id = 'ade67463-e86e-4431-9a09-9ec8245d7fde'; -- Indian Financial Markets
update public.chapters set effort_hours = 4.0 where id = '43493165-d775-4187-ada1-e13e222b0de1'; -- Indian Economy
update public.chapters set effort_hours = 3.0 where id = '4b3f6b95-92de-4d55-b0c9-39945f8127c7'; -- Entrepreneurship Scenario
update public.chapters set effort_hours = 3.0 where id = '3e15ef30-8c85-4282-98b3-63a824c14300'; -- Business Environment
update public.chapters set effort_hours = 3.0 where id = '7bb129e6-a1a8-467c-a451-2dc0de3b578f'; -- Key Government Institutions
update public.chapters set effort_hours = 3.0 where id = 'f86f0bde-b75e-4523-b7c4-66ee6d582259'; -- Global Environment
update public.chapters set effort_hours = 2.5 where id = '323f3db2-eb8e-4875-b499-881355738615'; -- Environmental Governance
update public.chapters set effort_hours = 2.5 where id = 'efe778c5-227b-48d5-9b78-c7789edf90bd'; -- AI and Business Environment
update public.chapters set effort_hours = 3.0 where id = 'af88bdee-a1d2-469e-9cf5-7d28eb290db8'; -- Elements of Corporate Governance
-- CSEET — Paper 4: Business Laws & Management
update public.chapters set effort_hours = 3.5 where id = 'c17b0998-712a-4849-82bc-843113196e20'; -- Introduction to Law
update public.chapters set effort_hours = 4.5 where id = 'd3ce8535-9d26-480c-ab3f-b8edb0a35f50'; -- Elements of Company Law
update public.chapters set effort_hours = 4.5 where id = '1288741b-5233-45d4-8b48-6154cf39d76f'; -- Elements of Law of Contracts
update public.chapters set effort_hours = 4.5 where id = 'a9fa55ec-3002-415c-acc4-f7b0e70f5a3f'; -- Elements of Law relating to Partnership and Limited Liabilit
update public.chapters set effort_hours = 4.5 where id = 'e47e1f45-ea29-4f16-9f83-8ff76d7ca202'; -- Elements of Law relating to Sale of Goods
update public.chapters set effort_hours = 4.5 where id = 'ca194184-5f96-49ee-a926-bf7ed4fe7042'; -- Elements of Law relating to Negotiable Instruments
update public.chapters set effort_hours = 3.5 where id = '9643bd85-74d5-4699-8408-3314fc82ac82'; -- Introduction to Management
update public.chapters set effort_hours = 4.5 where id = '10ebe939-c1a9-457c-95a5-35fc668c8ac6'; -- Functions of Management
update public.chapters set effort_hours = 4.5 where id = 'd8055152-b34c-42fa-94be-b51f7dc4ee5c'; -- Principles of Management and Modern Approaches
update public.chapters set effort_hours = 4.5 where id = '2e0814fe-2778-42f6-9d06-d8d5317743b1'; -- Management Knowledge for Company Secretaries
-- Executive — Paper 1: Jurisprudence, Interpretation & General Laws
update public.chapters set effort_hours = 4.0 where id = '81b0ec41-df8d-47b6-b8be-3d0f0539aa8c'; -- Sources of Law
update public.chapters set effort_hours = 5.0 where id = 'eb686792-b0e2-4702-9c49-dd6ba7090894'; -- Constitution of India
update public.chapters set effort_hours = 4.0 where id = '0a611bf4-d745-4561-9447-fc2f717ad443'; -- Interpretation of Statutes
update public.chapters set effort_hours = 4.0 where id = '96018da1-fd99-40e1-8092-560ecb2f3032'; -- Administrative Laws
update public.chapters set effort_hours = 4.0 where id = '21e2369e-2f42-4a88-9a16-38fdcf82dafa'; -- Law of Torts
update public.chapters set effort_hours = 4.0 where id = '96d06422-6a9a-4cb2-aeb9-96544f50a066'; -- Law relating to Civil Procedure
update public.chapters set effort_hours = 4.0 where id = '950f07ed-40af-4495-b85d-ba6763940774'; -- Laws relating to Crime and its Procedure
update public.chapters set effort_hours = 4.0 where id = '9c461d0b-f14c-42eb-809c-d279a18d94ba'; -- Law relating to Evidence
update public.chapters set effort_hours = 4.0 where id = '21704bb5-2868-4621-be72-a54d238c6744'; -- Law relating to Specific Relief
update public.chapters set effort_hours = 4.0 where id = '1bdf6801-8e51-4b21-aeaa-2dc6739f3125'; -- Law relating to Limitation
update public.chapters set effort_hours = 4.0 where id = 'caea2fa3-4dc3-4ce8-8923-d94e4ede0d99'; -- Arbitration, Mediation and Conciliation
update public.chapters set effort_hours = 4.0 where id = '2856f0f1-322b-43bc-b9ae-a275c8f87071'; -- Indian Stamp Law
update public.chapters set effort_hours = 4.0 where id = '24fd40f4-0f8d-4bd3-ae43-88b8265ac5c7'; -- Law relating to Registration of Documents
update public.chapters set effort_hours = 4.0 where id = '194b7daf-d4b6-413f-b62b-4922c22b59ab'; -- Right to Information Law
update public.chapters set effort_hours = 4.0 where id = '33c66b1e-d20b-4f3b-b455-951b53913c60'; -- Law relating to Information Technology
update public.chapters set effort_hours = 5.0 where id = 'ea4e9d09-1d69-4288-9b99-62b05589c1e6'; -- Contract Law (Indian Contract Act, 1872)
update public.chapters set effort_hours = 4.0 where id = 'd0a21d52-73ad-496d-a6a7-62051179c041'; -- Law relating to Sale of Goods
update public.chapters set effort_hours = 4.0 where id = '79955270-8ab1-436f-a806-37ba779513b4'; -- Law relating to Negotiable Instruments
-- Executive — Paper 2: Company Law & Practice
update public.chapters set effort_hours = 3.5 where id = '2be57804-d0b9-48d2-8907-6b1592c9657c'; -- Introduction to Company Law
update public.chapters set effort_hours = 5.0 where id = '29c01e9d-bd77-409a-921d-698e862431bd'; -- Legal Status and Types of Registered Companies
update public.chapters set effort_hours = 5.0 where id = '382b2ecc-4cc4-4cab-ab0c-959da1ce6460'; -- Memorandum and Articles of Associations and its Alteration
update public.chapters set effort_hours = 6.0 where id = '59f76dc3-d9cc-46f6-802d-d6c8a5a8504f'; -- Share and Share Capital – Concepts
update public.chapters set effort_hours = 5.0 where id = '171f6df4-7d20-414f-8797-90aa3f80e3ef'; -- Members and Shareholders
update public.chapters set effort_hours = 5.0 where id = '6a71217d-b133-478f-9fe9-690df262eb7b'; -- Debt Instruments – Concepts
update public.chapters set effort_hours = 5.0 where id = '5b2e0a28-90ed-46fb-b394-9e2bea2da187'; -- Charges
update public.chapters set effort_hours = 5.0 where id = '3840963a-5d0b-44c5-b4cc-452dad3af992'; -- Distribution of Profits
update public.chapters set effort_hours = 6.0 where id = '98101f5f-47d0-4e02-ac2f-8ae622ff4138'; -- Accounts and Auditors
update public.chapters set effort_hours = 6.0 where id = '0bd12573-0632-4027-a4a5-5d52e3dabca5'; -- Compromise, Arrangement and Amalgamations – Concepts
update public.chapters set effort_hours = 3.5 where id = 'e07c885d-5bf2-4838-9f70-f84dab780369'; -- Dormant Company
update public.chapters set effort_hours = 6.5 where id = '34396e8d-54bb-4b4b-b00e-35d9c3e7ca9b'; -- General Meetings
update public.chapters set effort_hours = 6.5 where id = '2a97d089-378d-48db-871e-e976301535a9'; -- Directors
update public.chapters set effort_hours = 5.5 where id = '14fabb4d-f84c-4192-93ae-bfb90d073780'; -- Board Composition and Powers of the Board
update public.chapters set effort_hours = 6.5 where id = 'f1ed15c7-cfef-4c61-bfef-f32183c1e49c'; -- Meetings of Board and its Committees
update public.chapters set effort_hours = 5.5 where id = '635acef0-5d02-4214-83c3-3b3cc85e92eb'; -- Annual Report – Concepts
update public.chapters set effort_hours = 5.5 where id = '8dbc436b-d0cd-437f-9183-4aca42fd1c2a'; -- Key Managerial Personnel (KMPs) and their Remuneration
-- Executive — Paper 3: Setting Up of Business, Industrial & Labour Laws
update public.chapters set effort_hours = 3.5 where id = 'cc027ce7-4a74-4db7-9137-14fe99a9964b'; -- Selection of Business Organization
update public.chapters set effort_hours = 3.5 where id = '18cb1f11-6dfe-4260-b6d4-b86e150fd01e'; -- Corporate Entities – Companies
update public.chapters set effort_hours = 3.5 where id = 'eb71d9a3-46a9-4d78-ad96-65336198548c'; -- Limited Liability Partnership
update public.chapters set effort_hours = 3.5 where id = 'b802900d-a50c-4728-9282-76b1439b4c5e'; -- Startups and its Registration
update public.chapters set effort_hours = 3.5 where id = '27c0677c-573b-4413-9472-227f913f222d'; -- Micro, Small and Medium Enterprises
update public.chapters set effort_hours = 3.5 where id = '2b429898-175f-4d85-9ca8-c6a13990bfb0'; -- Conversion of Business Entities
update public.chapters set effort_hours = 3.5 where id = 'dd891020-7871-40f1-a5f1-dca8dcf357d1'; -- Non-Corporate Entities
update public.chapters set effort_hours = 3.5 where id = '71fc1305-4d0c-4ed6-b063-4deb8049eb7a'; -- Financial Services Organization
update public.chapters set effort_hours = 3.5 where id = 'f5fbb33b-25d4-4dc9-8240-576fa0030bdf'; -- Business Collaborations
update public.chapters set effort_hours = 3.5 where id = 'bcaba830-7bdc-4318-8796-2b1d8a344be1'; -- Setting up of Branch Office / Liaison Office / Wholly Owned 
update public.chapters set effort_hours = 3.5 where id = '046b19f9-57d0-4892-98f2-225af34dfe38'; -- Setting up of Business outside India and Issues Relating The
update public.chapters set effort_hours = 3.5 where id = 'a93c8fe0-a585-4bc3-9d60-0a9a4447b853'; -- Identifying Laws applicable to Various Industries and their 
update public.chapters set effort_hours = 3.5 where id = 'd3ee4004-ea43-4149-8efc-092c12c034ec'; -- Various Initial Registrations and Licenses
update public.chapters set effort_hours = 4.5 where id = '5fc010bd-1367-45ff-803f-f4e1c804d431'; -- Constitution and Labour Laws
update public.chapters set effort_hours = 4.5 where id = '46dae025-508a-4e2a-996d-48e32fd1aa04'; -- Evaluation of Labour Legislation and need of Labour Code
update public.chapters set effort_hours = 4.5 where id = '9b81c535-cc77-480e-89d2-23e3be7bf7ec'; -- Law of Welfare & Working Condition
update public.chapters set effort_hours = 4.5 where id = '55c3e849-2999-4e09-85ed-e9e9eba87296'; -- Law of Industrial Relations
update public.chapters set effort_hours = 4.5 where id = 'b0f42587-e6bf-425d-9c75-49dd96a02411'; -- Law of Wages
update public.chapters set effort_hours = 4.5 where id = '74ca4af9-887e-4255-a245-fc5659cdba16'; -- Social Security Legislations
update public.chapters set effort_hours = 3.5 where id = 'a6dabe77-80ea-42c3-81a8-ca4e48fa35f3'; -- The Child and Adolescent Labour (Prohibition and Regulation)
-- Executive — Paper 4: Corporate Accounting & Financial Management
update public.chapters set effort_hours = 4.0 where id = '5d1ca979-baba-436c-a294-e76a7cd8e218'; -- Introduction to Accounting
update public.chapters set effort_hours = 4.0 where id = '6ff0470f-01fb-424b-945b-f2e448b299d9'; -- Introduction to Corporate Accounting
update public.chapters set effort_hours = 5.0 where id = '572de53b-e1ad-4ae4-8c78-5bfe1a642b66'; -- Accounting Standards (AS)
update public.chapters set effort_hours = 6.5 where id = 'c4e60369-1300-45e4-9b44-de0e0f47d960'; -- Accounting for Share Capital
update public.chapters set effort_hours = 5.0 where id = 'eb56acc1-0294-44ef-ac2b-1abdb0db59bb'; -- Accounting for Debentures
update public.chapters set effort_hours = 5.0 where id = '8fa96c60-adb0-49cb-91c0-4cb2d9b91a60'; -- Related Aspects of Company Accounts
update public.chapters set effort_hours = 6.5 where id = '4d20bcd1-a8d0-4634-890f-a28cd046104e'; -- Consolidation of Accounts
update public.chapters set effort_hours = 6.5 where id = 'f93f8daa-723f-438e-8147-1336303af921'; -- Financial Statement Analysis
update public.chapters set effort_hours = 6.5 where id = 'b5887696-4fad-48e8-891b-c4e614a8f8af'; -- Cash Flows
update public.chapters set effort_hours = 5.0 where id = '5444fff6-7b22-4762-9b81-4fb2808a0b7b'; -- Forecasting Financial Statements
update public.chapters set effort_hours = 4.0 where id = '5da32952-5c29-452b-8d7e-b84f1049e2bc'; -- Introduction (Financial Management)
update public.chapters set effort_hours = 4.0 where id = '2166ac9f-afdd-42bb-9b8c-ac094daa4344'; -- Time Value of Money
update public.chapters set effort_hours = 5.0 where id = '0476b574-fbdc-4c9d-a1b4-cb9ef058414a'; -- Capital Budgeting
update public.chapters set effort_hours = 4.0 where id = '0ab3a9de-2a05-49b1-abed-8d81ae66b2b0'; -- Cost of Capital
update public.chapters set effort_hours = 4.0 where id = 'd572dcce-8499-4896-8c28-cd931b8abd87'; -- Capital Structure
update public.chapters set effort_hours = 4.0 where id = '8118c4b8-6dd9-46d5-bce4-227deeb15de8'; -- Dividend Decisions
update public.chapters set effort_hours = 4.0 where id = '9e8bfb6d-d31c-4d93-b476-b84b8a2906d1'; -- Working Capital Management
update public.chapters set effort_hours = 4.0 where id = '80a0f50a-a8b3-47a4-abff-07142d16e44e'; -- Security Analysis
update public.chapters set effort_hours = 4.0 where id = '849ba045-3b83-4cea-ba0c-2bd0a3618501'; -- Operational Approach to Financial Decision
-- Executive — Paper 5: Capital Market & Securities Laws
update public.chapters set effort_hours = 4.0 where id = 'a2635431-ef6e-4718-bc68-61a7dbe140ed'; -- Basics of Capital Market
update public.chapters set effort_hours = 5.0 where id = '332cee71-14f1-497c-9789-ce12468397cf'; -- Secondary Market in India
update public.chapters set effort_hours = 5.0 where id = '8e54ea7c-32a6-42b6-b9af-c7ce0270942e'; -- Securities Contracts (Regulation) Act, 1956
update public.chapters set effort_hours = 5.0 where id = 'dc43a661-5bfe-4032-98e2-b361ed00c49b'; -- Securities and Exchange Board of India
update public.chapters set effort_hours = 5.0 where id = 'cd741d41-7e61-44af-8914-34183a2340f2'; -- Laws Governing to Depositories and Depository Participants
update public.chapters set effort_hours = 5.0 where id = 'be6bf7b4-3974-440d-aa22-c6c41fd90073'; -- Securities Market Intermediaries
update public.chapters set effort_hours = 5.0 where id = 'b7121f60-40dc-4327-a35b-cc13eea62e41'; -- International Financial Services Centres Authority (IFSCA)
update public.chapters set effort_hours = 5.5 where id = 'e29ca9f4-c582-456b-adce-09b1e5f9b6a0'; -- Issue of Capital & Disclosure Requirements
update public.chapters set effort_hours = 4.5 where id = '96d85831-6569-41e8-9b75-2c8f2fe30da3'; -- Share Based Employee Benefits and Sweat Equity
update public.chapters set effort_hours = 4.5 where id = '13540ab9-2e2c-4f6a-8560-884225a7291d'; -- Issue and Listing of Non-Convertible Securities
update public.chapters set effort_hours = 5.5 where id = 'bcbb1a1c-ebdb-4791-b904-d7e140733a79'; -- Listing Obligations and Disclosure Requirements
update public.chapters set effort_hours = 5.5 where id = '5627e5ad-038c-4e17-9bca-3317621fa428'; -- Acquisition of Shares and Takeovers – Concepts
update public.chapters set effort_hours = 5.5 where id = '7617009c-8f82-4c5c-8af0-e93910b4e51e'; -- Prohibition of Insider Trading
update public.chapters set effort_hours = 4.5 where id = 'dd8dde1b-9c78-4354-96c5-2afcb2bd0f5d'; -- Prohibition of Fraudulent and Unfair Trade Practices Relatin
update public.chapters set effort_hours = 4.5 where id = '57ed2247-f175-472d-8f00-af13d335289b'; -- Delisting of Equity Shares
update public.chapters set effort_hours = 4.5 where id = '5312b66a-0e93-4bf2-aad9-477c7ee696f5'; -- Buy-Back of Securities
update public.chapters set effort_hours = 4.5 where id = '116fd9f4-ec47-4454-ac73-d65fd7d5bb3d'; -- Mutual Funds
update public.chapters set effort_hours = 4.5 where id = '31b9b3aa-08f7-48f9-ad6a-31070250813e'; -- Collective Investment Schemes
-- Executive — Paper 6: Economic, Commercial & Intellectual Property Laws
update public.chapters set effort_hours = 5.0 where id = '181f0994-4eca-4825-9540-0b9c0f26e6b1'; -- Law relating to Foreign Exchange Management
update public.chapters set effort_hours = 4.0 where id = '03ebba1d-2975-4e18-9aec-ab46cac136a7'; -- Foreign Direct Investments – Regulations & Policy
update public.chapters set effort_hours = 4.0 where id = '7037e585-856d-4e5e-a91a-f76b3bb3ba18'; -- Overseas Direct Investments (ODI)
update public.chapters set effort_hours = 4.0 where id = '9973ed30-4900-4f8e-acef-5ed4d757a36c'; -- Foreign Trade Policy & Procedure
update public.chapters set effort_hours = 4.0 where id = '66fda637-4e39-434c-88b8-4b49eaaca072'; -- Law relating to Special Economic Zones
update public.chapters set effort_hours = 4.0 where id = 'e730f4a3-ed9f-4e7b-9f9d-b5ee2801b51b'; -- Law relating to Foreign Contribution Regulation
update public.chapters set effort_hours = 4.0 where id = '9a4e72fd-1be5-492a-98b3-799a62acd88b'; -- Prevention of Money Laundering
update public.chapters set effort_hours = 4.0 where id = 'fe353ea4-b18a-4006-aa26-7dd55eac1b05'; -- Competition Law
update public.chapters set effort_hours = 4.0 where id = '2d82943e-a957-4583-99a6-f55949f9dc9f'; -- Law relating to Consumer Protection
update public.chapters set effort_hours = 3.0 where id = '5099c00a-e566-40ed-a98c-406ea0866b0c'; -- Legal Metrology
update public.chapters set effort_hours = 4.0 where id = 'a6616be5-b4de-4a53-a5d9-29ae029e5346'; -- Real Estate Regulation and Development Law
update public.chapters set effort_hours = 5.0 where id = '9638bdd3-255d-4d6a-92cd-b3cd9e71dfdb'; -- Intellectual Property Rights
update public.chapters set effort_hours = 5.0 where id = '68309679-0fea-42d3-be88-d01719c556bd'; -- Law relating to Patents
update public.chapters set effort_hours = 5.0 where id = '6a24baad-2a53-4748-8e87-c50bf59b6998'; -- Law relating to Trade Marks
update public.chapters set effort_hours = 5.0 where id = '7e475480-fe8c-429d-b2cb-1585e55ea84b'; -- Law relating to Copyright
update public.chapters set effort_hours = 5.0 where id = '5d7a6717-71ca-44a9-86b4-395eba20dc99'; -- Law relating to Geographical Indications of Goods
update public.chapters set effort_hours = 5.0 where id = '8a4e7f78-89ff-4514-a34a-40257e02b20b'; -- Law relating to Industrial Designs
-- Executive — Paper 7: Tax Laws & Practice
update public.chapters set effort_hours = 3.0 where id = '09f1990a-4a64-4357-88e8-5e7934b9edad'; -- Direct Taxes – At a Glance
update public.chapters set effort_hours = 4.0 where id = 'f825fc90-5761-46cb-a869-dc62d944adc7'; -- Basic Concept of Income Tax
update public.chapters set effort_hours = 4.0 where id = '0552da1a-3655-458c-b1c4-6c1254afb21b'; -- Incomes which do not form part of Total Income
update public.chapters set effort_hours = 4.0 where id = '85bf91f9-276a-4dfb-ae5d-ebb6b39bafe8'; -- Income under the head Salary
update public.chapters set effort_hours = 4.0 where id = '68c36dd1-40dc-49ea-b6f7-0b6ad172df74'; -- Income under the head House Property
update public.chapters set effort_hours = 5.0 where id = 'e264b53a-6605-46a6-ae8f-f6a7a0cb3c3a'; -- Profits and Gains from Business and Profession
update public.chapters set effort_hours = 5.0 where id = '02523074-cab1-4bc5-be0e-a134b294710c'; -- Capital Gains
update public.chapters set effort_hours = 4.0 where id = 'e0805bbf-9e4c-4b12-9907-fe9311bfadbf'; -- Income from Other Sources
update public.chapters set effort_hours = 4.0 where id = 'a9bd497c-f746-408c-bd78-7b25d6aca36b'; -- Clubbing provisions and Set off and / or Carry forward of Lo
update public.chapters set effort_hours = 4.0 where id = '1a011956-6908-40b5-8712-cd8e136dcaa2'; -- Deductions
update public.chapters set effort_hours = 5.0 where id = 'fe59ed74-db47-469c-a850-9ed8c568318c'; -- Computation of Total Income and Tax Liability of various Ent
update public.chapters set effort_hours = 4.0 where id = '458f230d-d93a-4461-9f81-df142bce56b3'; -- Classification and Tax incidence on Companies
update public.chapters set effort_hours = 5.0 where id = '24e83917-1cea-4ab2-8ef1-e81345d0229c'; -- Procedural Compliance
update public.chapters set effort_hours = 4.0 where id = '0240a07c-7c24-49c8-994a-b281dea4b3f5'; -- Concept of Indirect Taxes at a Glance
update public.chapters set effort_hours = 4.0 where id = '09776a0c-6bb3-4fbd-8850-b294f0b9bbcc'; -- Basics of Goods and Services Tax 'GST'
update public.chapters set effort_hours = 5.5 where id = '8edbc24b-5c34-4874-aade-28d7d239dac0'; -- Levy and Collection of GST
update public.chapters set effort_hours = 6.5 where id = 'fb6072a0-37e4-4bef-8584-d426edbeeaa1'; -- Time, Value & Place of Supply
update public.chapters set effort_hours = 6.5 where id = 'b7578db3-d039-4035-862b-32c39e95be65'; -- Input Tax Credit & Computation of GST Liability
update public.chapters set effort_hours = 6.5 where id = '86b5fc1f-08a9-4552-972d-c37981556135'; -- Procedural Compliance under GST
update public.chapters set effort_hours = 4.0 where id = '39874b5c-4709-4d49-b9a6-ae2c1212b917'; -- Overview of Customs Act
-- Professional — Paper 1: Environmental, Social and Governance (ESG): Principles and Practice
update public.chapters set effort_hours = 3.0 where id = 'c0888bab-9e77-4f30-af0e-982e83febc87'; -- Conceptual Framework of Corporate Governance
update public.chapters set effort_hours = 3.0 where id = '251d5a36-37f0-4e69-86b1-92e3b7fff0fc'; -- Legislative Framework of Corporate Governance in India
update public.chapters set effort_hours = 3.0 where id = 'ae6f0e62-e5fb-47fe-88b6-62c45d38fc11'; -- Board Effectiveness / Building Better Boards
update public.chapters set effort_hours = 3.0 where id = '4a34c73e-34bb-4e9e-aad0-9569d222025b'; -- Boards Processes through Secretarial Standards
update public.chapters set effort_hours = 3.0 where id = '971d2308-b8b4-4fcb-9a50-a184828e03b1'; -- Board Committees
update public.chapters set effort_hours = 3.0 where id = 'c57d7f3f-99a3-439f-bef3-e9d2d6c66798'; -- Building Better Boards (merged with Lesson 3)
update public.chapters set effort_hours = 3.0 where id = '1084be41-efa8-4f76-80a2-b2747329882d'; -- Concept of Governance in Professional Managed Company & Prom
update public.chapters set effort_hours = 3.0 where id = 'd50e56c5-bf54-43aa-9129-5bb0d09ac82b'; -- Board Disclosures and Website Disclosures
update public.chapters set effort_hours = 3.0 where id = '1d1b1583-8870-42e9-8188-b181003efb5a'; -- Data Governance
update public.chapters set effort_hours = 3.0 where id = '5e4cfb47-4810-4e80-a018-b32583a0b6d7'; -- Stakeholders Rights
update public.chapters set effort_hours = 3.0 where id = 'c53dba40-f04e-4e04-9c57-02111f207cac'; -- Business Ethics, Code of Conduct and Anti-Bribery
update public.chapters set effort_hours = 3.0 where id = '1b2eb4da-a910-4a74-8cbe-83bdd3aa1c5a'; -- Board's Accountability on ESG
update public.chapters set effort_hours = 3.0 where id = 'de68ee97-ebe1-4785-ab23-98210aaf2cfa'; -- Environment
update public.chapters set effort_hours = 3.0 where id = 'e01df254-1de0-4860-b097-f586c3ebe99e'; -- CSR (Corporate Social Responsibility)
update public.chapters set effort_hours = 2.5 where id = 'aa7fe40c-6342-42c5-a7e4-c41311a58502'; -- Green Initiatives
update public.chapters set effort_hours = 3.0 where id = '083f2514-6ed8-4070-8d2b-fbbc8c31def5'; -- Governance Influencers
update public.chapters set effort_hours = 3.0 where id = '2b5dc23e-03c3-4602-a588-ac53cf0b3118'; -- Empowerment of the Company Secretary Profession
update public.chapters set effort_hours = 9.5 where id = '7e6b953e-033f-44fc-a3d7-b35c6819d7a0'; -- Risk Management
update public.chapters set effort_hours = 6.0 where id = '258ec560-56f0-466b-8e0c-1140714e3037'; -- Sustainability Audit; ESG Rating; Emerging Mandates from Gov
update public.chapters set effort_hours = 6.0 where id = 'dc4b0b70-290b-4cca-aebf-090b95129cd2'; -- Integrated Reporting Framework; Global Reporting Initiative 
-- Professional — Paper 2: Drafting, Pleadings and Appearances
update public.chapters set effort_hours = 5.0 where id = '067212ba-ec01-4d83-b3f7-1720fb128b5b'; -- Types of Documents
update public.chapters set effort_hours = 6.5 where id = '3627dd5d-5222-46d9-8614-b526ee296bb7'; -- General Principles of Drafting
update public.chapters set effort_hours = 6.5 where id = '8959c35a-7b56-4d89-a910-3e635e163281'; -- Laws relating to Drafting and Conveyancing
update public.chapters set effort_hours = 8.0 where id = '9ddfce53-73a6-443f-b850-38e7ca7eb772'; -- Drafting of Agreements, Deeds and Documents
update public.chapters set effort_hours = 8.0 where id = '8d494700-ff48-4cc9-80f2-392fa758c695'; -- Drafting of Commercial Contracts
update public.chapters set effort_hours = 8.0 where id = 'fafd3d3f-31ed-4c11-bd0d-06662ccf5a46'; -- Documents under Companies Act, 2013
update public.chapters set effort_hours = 6.5 where id = 'aab6f14f-f2b6-4a6e-a947-6f19f1b466f2'; -- Art of Opinion Writing
update public.chapters set effort_hours = 6.5 where id = 'a49c9806-0e3e-408d-89b9-bc2d3721f35b'; -- Commercial Contract Management
update public.chapters set effort_hours = 4.0 where id = '005a80f1-0b79-4e69-91f9-c0024a88dc99'; -- Judicial & Administrative Framework
update public.chapters set effort_hours = 4.0 where id = '26d5b0f2-54c1-4154-9c0a-bfe3916e08d3'; -- Pleadings
update public.chapters set effort_hours = 4.0 where id = '0bb235dd-7a48-4727-afa5-55396488268b'; -- Art of Advocacy and Appearances
update public.chapters set effort_hours = 4.0 where id = 'bf0daccd-229f-4356-ae39-ad6ea7c5861c'; -- Applications, Petitions and Appeals under Companies Act, 201
update public.chapters set effort_hours = 4.0 where id = '6c771548-e964-4fb8-b88a-4f5878760353'; -- Adjudications and Appeals under SEBI Laws
update public.chapters set effort_hours = 4.0 where id = '7ef7107f-a9a3-4cbf-9a0a-2469cc206384'; -- Appearance before other Regulatory and Quasi-judicial Author
-- Professional — Paper 3: Compliance Management, Audit and Due Diligence
update public.chapters set effort_hours = 4.5 where id = '38a2b559-41e5-41ee-b4c7-528d23f238ab'; -- Compliance Framework
update public.chapters set effort_hours = 4.5 where id = '9e077a65-dfd8-43aa-8094-f9d68ce64973'; -- Documentation & Maintenance of Records
update public.chapters set effort_hours = 4.5 where id = 'b4a40517-f2ab-42bc-b1db-cde7748d305d'; -- Signing and Certification
update public.chapters set effort_hours = 4.5 where id = '50c26890-43ec-4dab-9fca-5f2dec1be8c5'; -- Legal Framework Governing Company Secretaries
update public.chapters set effort_hours = 3.5 where id = '63ce68c3-241a-476d-844d-fb82cd007a08'; -- Values, Ethics and Professional Conduct
update public.chapters set effort_hours = 4.5 where id = '49281236-102c-4bce-9ac1-4a26652c2d99'; -- Non-Compliances, Penalties and Adjudications
update public.chapters set effort_hours = 4.5 where id = 'e6d4bd17-a7b3-4132-8633-bc5572d66716'; -- Relief and Remedies
update public.chapters set effort_hours = 5.0 where id = 'f322b461-8753-4bde-9016-c83e7d6bf3eb'; -- Concepts of Various Audits
update public.chapters set effort_hours = 5.0 where id = '81d528c5-cd45-4a64-9742-5f133ca4e657'; -- Audit Engagement
update public.chapters set effort_hours = 5.0 where id = '9dc19861-c3a3-479e-b5ec-1f59dde55202'; -- Audit Principles and Techniques
update public.chapters set effort_hours = 5.0 where id = 'd982f144-3d1a-4e69-ab76-acaa227b09da'; -- Audit Process and Documentation
update public.chapters set effort_hours = 5.0 where id = '3d9e6ef0-2ced-437d-ad39-e9e3270148e8'; -- Forming an Opinion & Reporting
update public.chapters set effort_hours = 6.5 where id = '9880c78f-c707-47a2-b7dd-8fa38a8cf899'; -- Secretarial Audit
update public.chapters set effort_hours = 5.0 where id = 'e9e8c3ca-91b6-442a-9d44-647cb866f106'; -- Internal Audit & Performance Audit
update public.chapters set effort_hours = 5.0 where id = '5da73ff2-95e0-41fb-8077-8bb0ba94e751'; -- Peer Review and Quality Review
update public.chapters set effort_hours = 6.5 where id = '6638f674-0992-4ded-892c-1bfd2d6e8500'; -- Due Diligence
-- Professional — Paper 4.1: CSR & SOCIAL GOVERNANCE
update public.chapters set effort_hours = 4.5 where id = '77923577-7b02-4e13-8ca3-1b33f744ef9b'; -- Corporate Social Responsibility
update public.chapters set effort_hours = 4.5 where id = 'a1d5cc3f-a67c-49eb-9d6e-58401d6d79c4'; -- CSR Policy
update public.chapters set effort_hours = 4.5 where id = 'a8b97ac8-29a7-4053-8610-2dff5b7758ae'; -- CSR Projects & Implementation Agency
update public.chapters set effort_hours = 4.5 where id = 'b4d1907b-1dee-4283-b1ac-dbdc5cb56444'; -- Social Impact Assessment & CSR Audit
update public.chapters set effort_hours = 4.5 where id = '893b691c-0a40-4177-b0a8-4484632108cb'; -- Guidelines on CSR
update public.chapters set effort_hours = 4.5 where id = '0a7c5f88-f94c-4c4c-894c-223bc3bd4521'; -- CSR and Sustainable Development Goals
update public.chapters set effort_hours = 4.5 where id = 'c4130865-f8ea-455a-8126-3064f7ab3368'; -- Impact of CSR
update public.chapters set effort_hours = 3.5 where id = 'a0ebc6a0-322c-4f92-a525-7570c8a58bc1'; -- Social Governance
update public.chapters set effort_hours = 3.5 where id = 'fcba20b9-674d-4fa1-9bd9-20fd17a8e6a3'; -- Social Stock Exchange
update public.chapters set effort_hours = 3.5 where id = 'c2dbd07f-8058-4f7b-b171-64c20830a1dd'; -- Contribution of Non-Corporate Entities (NCE) in Social Gover
update public.chapters set effort_hours = 3.5 where id = 'ea39a27c-c71f-4d08-b51a-3e4a28a10185'; -- Societies and Trusts
update public.chapters set effort_hours = 3.5 where id = '69fb26e6-89b4-49f7-803f-2c2c84f2ab5c'; -- Partnership Firms
-- Professional — Paper 4.2: Internal & Forensic Audit
update public.chapters set effort_hours = 4.5 where id = 'b4fb4543-6e44-4f28-870b-54fb7c03bb87'; -- Internal Audit: Introduction & Overview
update public.chapters set effort_hours = 4.5 where id = '36e7f3db-a086-446a-a14b-73542c3de0bb'; -- Practices related to Internal Auditing
update public.chapters set effort_hours = 4.5 where id = 'b2397b84-fb86-43c1-9714-342373ab9e07'; -- Internal Audit Tools and Techniques
-- Professional — Paper 4.3: Intellectual Property Rights – Law & Practice
update public.chapters set effort_hours = 3.5 where id = 'd5e2d727-539f-499f-bd65-266aced9b3ac'; -- Introduction
update public.chapters set effort_hours = 4.5 where id = 'acef0ea6-01f0-4ecd-a226-c975b4614203'; -- Types of Intellectual Property
update public.chapters set effort_hours = 4.5 where id = 'f5b2ca4b-fe78-4b24-a37c-017cefe11a43'; -- Role of International Institutions
update public.chapters set effort_hours = 4.5 where id = '5d43d51f-2b18-4ba7-bead-37ef6faf5a3d'; -- Indian Patent Law and its Developments
update public.chapters set effort_hours = 4.5 where id = '5fed5163-46fe-4131-8795-42571b0b7f8a'; -- Patent Databases and Patent Information System
update public.chapters set effort_hours = 4.5 where id = '743bfb64-230b-49a1-8cef-d4b44238af04'; -- Patent Documentation, Examination and Infringement
update public.chapters set effort_hours = 4.5 where id = 'fc8e4b80-ded8-4f76-b2c7-8758ad35dcb3'; -- Trademarks
update public.chapters set effort_hours = 4.5 where id = '92a2e2af-17ed-4363-9bb0-27dab545d064'; -- Copyrights
-- Professional — Paper 4.4: Artificial Intelligence, Data Analytics and Cyber Security – Laws & Practice
update public.chapters set effort_hours = 5.5 where id = 'cc2e12ff-f38c-41bd-a1e5-0faca455fc92'; -- Artificial Intelligence ("AI") – Introduction and Basics
update public.chapters set effort_hours = 5.5 where id = 'd535192f-8591-4f5a-aa23-f47902b2801d'; -- Cyber Security
update public.chapters set effort_hours = 5.5 where id = 'b1446d4b-0403-4d2b-8320-de4be54b9815'; -- Cyber Threats and Cyber Laws
update public.chapters set effort_hours = 5.5 where id = '3984b252-7be2-4c04-ab30-193ad374f3ea'; -- Cyber Crimes and Investigation Procedures
update public.chapters set effort_hours = 5.5 where id = '54db9c62-ab07-4498-8d03-8856b1d55d43'; -- Regulatory Framework on AI, Cyber Security and Cyberspace
update public.chapters set effort_hours = 5.5 where id = '583f592b-56d1-4288-8130-ca0acc3fbc78'; -- Data Analytics and Law
update public.chapters set effort_hours = 5.5 where id = 'f4ccce64-2449-43c5-add9-cee46094083d'; -- Computer Hardware and Software
update public.chapters set effort_hours = 5.5 where id = '2aab4e5e-584e-490c-8356-bb37900c5fcf'; -- Network Basics and Security
update public.chapters set effort_hours = 5.5 where id = 'c959297b-3151-422a-81da-8bd2cfeec6f6'; -- Softwares and Software Security
update public.chapters set effort_hours = 5.5 where id = '26e38dc3-b00f-4faf-93d6-408bf809e6a7'; -- Database Management
update public.chapters set effort_hours = 5.5 where id = '8e5b9c75-8b8d-45f6-bac3-3c91a30c75e8'; -- Data Analytics (incl. Data Recovery / Forensics)
update public.chapters set effort_hours = 5.5 where id = '25dad77d-9001-4f9d-8d2a-0f4d0dc5167c'; -- Information Systems
-- Professional — Paper 4.5: Advanced Direct Tax Laws & Practice
update public.chapters set effort_hours = 9.0 where id = 'cdc2c2ff-5cd3-42e1-8258-9846bf4d431a'; -- Computation of Total Income, Tax Liability and Filing of Ret
update public.chapters set effort_hours = 9.0 where id = 'afa215de-4462-42ed-92f3-88b1ffc7f720'; -- Computation of Total Income, Tax Liability and Filing of Ret
update public.chapters set effort_hours = 7.0 where id = 'e7b7acf7-fed0-4d81-8782-2cd7aebaa638'; -- Income Tax Implication on specified transactions
update public.chapters set effort_hours = 7.0 where id = 'c78bebb0-956d-4933-acd4-ca48baa3dc8d'; -- Tax Audit
update public.chapters set effort_hours = 7.0 where id = '0101b609-5a7e-4b86-b175-9f332472e824'; -- Assessment
update public.chapters set effort_hours = 7.0 where id = '61916ed1-9566-48d3-8834-b42f40e28083'; -- Appeals
update public.chapters set effort_hours = 9.0 where id = '47f59920-0b95-45e5-9f40-83d19029f638'; -- Transfer Pricing & General Anti Avoidance Rules "GAAR"
update public.chapters set effort_hours = 9.0 where id = '63ec75e0-6295-4a8e-b0d8-9cb533c4787b'; -- Double Taxation Avoidance Agreement (DTAA)
-- Professional — Paper 5: Strategic Management and Corporate Finance
update public.chapters set effort_hours = 4.0 where id = 'c17d16c9-794f-485d-a8ac-d2bb9fa6028c'; -- Introduction to Strategic Management
update public.chapters set effort_hours = 5.0 where id = '9babff9a-892c-489c-b2d8-512a17cf9147'; -- Analyzing the External and Internal Environment
update public.chapters set effort_hours = 5.0 where id = '7bbe572f-2922-44bd-8fee-d564674122a8'; -- Business Policy and Formulation of Functional Strategy
-- Professional — Paper 6: Corporate Restructuring, Valuation and Insolvency
update public.chapters set effort_hours = 4.5 where id = '61502a8e-ad1e-4700-8ff6-112ae9e010d4'; -- Types of Corporate Restructuring
update public.chapters set effort_hours = 4.5 where id = '90ce335e-ed7f-445b-acba-ef91e22e29bc'; -- Acquisition of Company/Business
update public.chapters set effort_hours = 3.5 where id = '35cbf8bd-4243-4706-aed0-b3fbe2f2c444'; -- Overview of Business Valuation
update public.chapters set effort_hours = 5.5 where id = 'd2103962-c52e-42da-9bab-69cab6c5126f'; -- Valuation of Business and Assets for Corporate Restructuring
update public.chapters set effort_hours = 5.5 where id = '5985209e-6c2a-457c-b9f7-352c16f4a70b'; -- Insolvency
-- Professional — Paper 7.1: Arbitration, Mediation & Conciliation
update public.chapters set effort_hours = 4.5 where id = 'ed3790f3-8f8d-450d-86fd-c8fc2659b6b3'; -- Arbitration: Introduction, Agreements and its Institutions
update public.chapters set effort_hours = 4.5 where id = '22d374e7-a96f-4654-8b91-ea37077c493e'; -- Arbitration Procedure, Appointment of an Arbitrator and Othe
-- Professional — Paper 7.3: Labour Laws & Practice
update public.chapters set effort_hours = 4.0 where id = '102a1d66-9aef-4f28-80e1-699055e8ef1a'; -- Constitution and Labour Laws
update public.chapters set effort_hours = 4.0 where id = 'aef8624b-b930-4434-88f2-bf10b4c8b2b2'; -- International Labour Organization
update public.chapters set effort_hours = 4.0 where id = '9fa85594-1d6c-413d-a172-8a72a4f9ceb0'; -- Law of Welfare & Working Condition

commit;
