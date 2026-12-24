export interface DemoImage {
  photoId: string;
  sourceSearch: string;
}

export interface DemoDepartmentSeed {
  key: string;
  name: string;
  slug: string;
  description: string;
  image: DemoImage;
}

export interface DemoDoctorSeed {
  key: string;
  department: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  professionalTitle: string;
  specialization: string;
  qualifications: string[];
  yearsOfExperience: number;
  consultationFee: number;
  consultationModes: ("online" | "in_person")[];
  clinicAffiliation: string;
  location: string;
  languages: string[];
  bio: string;
  image: DemoImage;
}

const image = (photoId: string, sourceSearch: string): DemoImage => ({
  photoId,
  sourceSearch,
});

export const demoDepartments: DemoDepartmentSeed[] = [
  {
    key: "department-cardiology",
    name: "Cardiology",
    slug: "cardiology",
    description:
      "Heart and circulatory health, including prevention, assessment, and ongoing care.",
    image: image("photo-1624727828489-a1e03b79bba8", "heart doctor cardiology hospital"),
  },
  {
    key: "department-neurology",
    name: "Neurology",
    slug: "neurology",
    description:
      "Care focused on the brain, spinal cord, nerves, and related neurological conditions.",
    image: image("photo-1631217868264-e5b90bb7e133", "neurology consultation"),
  },
  {
    key: "department-pediatrics",
    name: "Pediatrics",
    slug: "pediatrics",
    description:
      "Child and adolescent health services designed around growing families.",
    image: image("photo-1632053002928-1919605ee6f7", "pediatrician child clinic"),
  },
  {
    key: "department-dermatology",
    name: "Dermatology",
    slug: "dermatology",
    description:
      "Assessment and care for skin, hair, and nail health across all ages.",
    image: image("photo-1713085085470-fba013d67e65", "dermatology consultation"),
  },
  {
    key: "department-orthopedics",
    name: "Orthopedics",
    slug: "orthopedics",
    description:
      "Musculoskeletal care for bones, joints, muscles, and movement.",
    image: image("photo-1649751361457-01d3a696c7e6", "orthopedic surgeon physiotherapy patient"),
  },
  {
    key: "department-general-medicine",
    name: "General Medicine",
    slug: "general-medicine",
    description:
      "Primary and adult medical care, including routine assessments and health guidance.",
    image: image("photo-1638202993928-7267aad84c31", "primary care doctor consultation"),
  },
];

export const bmdcLicenseNumbers: Record<string, string> = {
  "doctor-cardiology-01": "BMDC-A-42819",
  "doctor-cardiology-02": "BMDC-A-51904",
  "doctor-neurology-01": "BMDC-A-33762",
  "doctor-neurology-02": "BMDC-A-60418",
  "doctor-pediatrics-01": "BMDC-A-47251",
  "doctor-pediatrics-02": "BMDC-A-58320",
  "doctor-dermatology-01": "BMDC-A-39146",
  "doctor-dermatology-02": "BMDC-A-61705",
  "doctor-orthopedics-01": "BMDC-A-45573",
  "doctor-orthopedics-02": "BMDC-A-52681",
  "doctor-general-medicine-01": "BMDC-A-34892",
  "doctor-general-medicine-02": "BMDC-A-57013",
};

export const demoDoctorsSeed: DemoDoctorSeed[] = [
  {
    key: "doctor-cardiology-01",
    department: "cardiology",
    firstName: "Amina",
    lastName: "Rahman",
    email: "care+cardiology01@example.invalid",
    phone: "+8801711000001",
    professionalTitle: "Consultant Cardiologist",
    specialization: "Preventive and General Cardiology",
    qualifications: ["MBBS (DMC)", "FCPS (Cardiology)"],
    yearsOfExperience: 12,
    consultationFee: 1200,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Heart & Vascular Clinic, Dhanmondi",
    location: "Dhanmondi, Dhaka",
    languages: ["Bangla", "English"],
    bio: "A consultant cardiologist with 12 years of experience in preventive cardiology, hypertension management, lipid disorders, ECG assessment, and long-term cardiovascular risk reduction.",
    image: image("photo-1559839734-2b71ea197ec2", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-cardiology-02",
    department: "cardiology",
    firstName: "Farhan",
    lastName: "Kabir",
    email: "care+cardiology02@example.invalid",
    phone: "+8801711000002",
    professionalTitle: "Consultant Cardiologist",
    specialization: "Cardiac Risk Assessment",
    qualifications: ["MBBS (DMC)", "MD (Internal Medicine)"],
    yearsOfExperience: 9,
    consultationFee: 1000,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Heart & Vascular Clinic, Gulshan",
    location: "Gulshan, Dhaka",
    languages: ["Bangla", "English", "Hindi"],
    bio: "A cardiology consultant with 9 years of experience evaluating cardiac symptoms, heart disease risk factors, hypertension, arrhythmia concerns, and individualized preventive care plans.",
    image: image("photo-1622253692010-333f2da6031d", "male clinician in waist-up portrait"),
  },
  {
    key: "doctor-neurology-01",
    department: "neurology",
    firstName: "Nusrat",
    lastName: "Jahan",
    email: "care+neurology01@example.invalid",
    phone: "+8801811000003",
    professionalTitle: "Senior Consultant Neurologist",
    specialization: "General Neurology",
    qualifications: ["MBBS (DMC)", "FCPS (Neurology)"],
    yearsOfExperience: 11,
    consultationFee: 1300,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Neuro & Spine Centre, Uttara",
    location: "Uttara, Dhaka",
    languages: ["Bangla", "English"],
    bio: "A neurologist with 11 years of experience managing headaches, epilepsy, neuropathy, dizziness, sleep-related neurological symptoms, and complex neurological presentations.",
    image: image("photo-1594824476967-48c8b964273f", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-neurology-02",
    department: "neurology",
    firstName: "Rafiq",
    lastName: "Hasan",
    email: "care+neurology02@example.invalid",
    phone: "+8801811000004",
    professionalTitle: "Consultant Neurologist",
    specialization: "Headache and Nerve Health",
    qualifications: ["MBBS (CMC)", "MD (Neurology)"],
    yearsOfExperience: 8,
    consultationFee: 1100,
    consultationModes: ["online"],
    clinicAffiliation: "CareSync Neurocare Clinic, Chattogram",
    location: "Chattogram",
    languages: ["Bangla", "English"],
    bio: "A consultant neurologist with 8 years of experience in headache disorders, nerve pain, migraine management, neuropathy assessment, and long-term neurological follow-up.",
    image: image("photo-1537368910025-700350fe46c7", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-pediatrics-01",
    department: "pediatrics",
    firstName: "Samira",
    lastName: "Chowdhury",
    email: "care+pediatrics01@example.invalid",
    phone: "+8801911000005",
    professionalTitle: "Consultant Pediatrician",
    specialization: "General Pediatrics",
    qualifications: ["MBBS (DMC)", "DCH (Pediatrics)"],
    yearsOfExperience: 10,
    consultationFee: 900,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Children's Health Clinic, Banani",
    location: "Banani, Dhaka",
    languages: ["Bangla", "English"],
    bio: "A pediatric consultant with 10 years of experience providing preventive care, growth and development monitoring, vaccination guidance, and treatment for common childhood illnesses.",
    image: image("photo-1643297654416-05795d62e39c", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-pediatrics-02",
    department: "pediatrics",
    firstName: "Imran",
    lastName: "Hossain",
    email: "care+pediatrics02@example.invalid",
    phone: "+8801911000006",
    professionalTitle: "Consultant Pediatrician",
    specialization: "Child Wellness and Development",
    qualifications: ["MBBS (SOMCH)", "FCPS (Pediatrics)"],
    yearsOfExperience: 7,
    consultationFee: 850,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Child & Adolescent Clinic, Sylhet",
    location: "Sylhet",
    languages: ["Bangla", "English"],
    bio: "A pediatric specialist with 7 years of experience in child wellness, developmental assessment, respiratory infections, nutrition, immunization, and adolescent health.",
    image: image("photo-1582750433449-648ed127bb54", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-dermatology-01",
    department: "dermatology",
    firstName: "Mehnaz",
    lastName: "Islam",
    email: "care+dermatology01@example.invalid",
    phone: "+8801611000007",
    professionalTitle: "Consultant Dermatologist",
    specialization: "Medical Dermatology",
    qualifications: ["MBBS (DMC)", "DDV (Dermatology)"],
    yearsOfExperience: 13,
    consultationFee: 1000,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Skin & Hair Centre, Dhanmondi",
    location: "Dhanmondi, Dhaka",
    languages: ["Bangla", "English"],
    bio: "A dermatologist with 13 years of experience diagnosing and managing acne, eczema, hair and nail disorders, chronic rashes, pigmentation, and allergic skin conditions.",
    image: image("photo-1659353888633-bc0db91345df", "female clinician in waist-up portrait"),
  },
  {
    key: "doctor-dermatology-02",
    department: "dermatology",
    firstName: "Tanvir",
    lastName: "Ahmed",
    email: "care+dermatology02@example.invalid",
    phone: "+8801611000008",
    professionalTitle: "Consultant Dermatologist",
    specialization: "Clinical and Cosmetic Dermatology",
    qualifications: ["MBBS (Rajshahi Medical)", "FCPS (Dermatology)"],
    yearsOfExperience: 6,
    consultationFee: 950,
    consultationModes: ["online"],
    clinicAffiliation: "CareSync Dermatology Clinic, Rajshahi",
    location: "Rajshahi",
    languages: ["Bangla", "English"],
    bio: "A dermatology consultant with 6 years of experience in medical and cosmetic dermatology, including acne care, eczema, fungal infections, pigmentation, and skin allergy assessment.",
    image: image("photo-1612349317150-e413f6a5b16d", "male doctor in bright white-coat waist-up portrait"),
  },
  {
    key: "doctor-orthopedics-01",
    department: "orthopedics",
    firstName: "Sharmin",
    lastName: "Akter",
    email: "care+orthopedics01@example.invalid",
    phone: "+8801511000009",
    professionalTitle: "Consultant Orthopedic Surgeon",
    specialization: "Joint and Musculoskeletal Care",
    qualifications: ["MBBS (DMC)", "MS (Orthopedics)"],
    yearsOfExperience: 14,
    consultationFee: 1400,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Bone, Joint & Mobility Centre, Gulshan",
    location: "Gulshan, Dhaka",
    languages: ["Bangla", "English"],
    bio: "An orthopedic surgeon with 14 years of experience treating joint pain, arthritis, fractures, sports injuries, spine conditions, and musculoskeletal mobility concerns.",
    image: image("photo-1659353886868-753b0c5c5772", "female doctor in bright white-coat stethoscope portrait"),
  },
  {
    key: "doctor-orthopedics-02",
    department: "orthopedics",
    firstName: "Arif",
    lastName: "Mahmood",
    email: "care+orthopedics02@example.invalid",
    phone: "+8801511000010",
    professionalTitle: "Orthopedic & Sports Medicine Consultant",
    specialization: "Sports and Rehabilitation Medicine",
    qualifications: ["MBBS (KMC)", "FCPS (Orthopedics)"],
    yearsOfExperience: 9,
    consultationFee: 1150,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Sports & Rehabilitation Clinic, Khulna",
    location: "Khulna",
    languages: ["Bangla", "English"],
    bio: "An orthopedic consultant with 9 years of experience in sports injuries, rehabilitation planning, chronic joint pain, knee and shoulder care, and post-injury recovery.",
    image: image("photo-1637059824899-a441006a6875", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-general-medicine-01",
    department: "general-medicine",
    firstName: "Zarin",
    lastName: "Tasnim",
    email: "care+general01@example.invalid",
    phone: "+8801711000011",
    professionalTitle: "Senior Consultant in Internal Medicine",
    specialization: "Primary and Adult Care",
    qualifications: ["MBBS (DMC)", "FCPS (Medicine)"],
    yearsOfExperience: 15,
    consultationFee: 800,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync General Medicine Clinic, Mirpur",
    location: "Mirpur, Dhaka",
    languages: ["Bangla", "English"],
    bio: "An internal medicine consultant with 15 years of experience in adult primary care, chronic disease management, fever evaluation, metabolic health, and coordinated specialist referrals.",
    image: image("photo-1666214280557-f1b5022eb634", "female clinical specialist in waist-up portrait"),
  },
  {
    key: "doctor-general-medicine-02",
    department: "general-medicine",
    firstName: "Mahmudul",
    lastName: "Karim",
    email: "care+general02@example.invalid",
    phone: "+8801711000012",
    professionalTitle: "Consultant in Family Medicine",
    specialization: "Family and Preventive Medicine",
    qualifications: ["MBBS (Sher-e-Bangla Medical)", "MPH (Public Health)"],
    yearsOfExperience: 5,
    consultationFee: 700,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Family Medicine & Wellness Clinic, Barishal",
    location: "Barishal",
    languages: ["Bangla", "English"],
    bio: "A family medicine physician with 5 years of experience providing preventive care, routine adult health assessments, vaccination guidance, lifestyle counselling, and management of common conditions.",
    image: image("photo-1622902046580-2b47f47f5471", "male doctor in waist-up clinical portrait"),
  },
];

export const demoDoctors: DemoDoctorSeed[] = demoDoctorsSeed.map((doctor) => ({
  ...doctor,
  qualifications: doctor.qualifications.map(
    (qualification) => `${qualification} (demo)`,
  ),
  bio: `${doctor.bio} Disclosed demo profile: not a real clinician and not bookable.`,
}));

export const unsplashLicenseUrl = "https://unsplash.com/license";
