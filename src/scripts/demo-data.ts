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

const demoDisclaimer =
  "Fictional demo profile only. This person is not a real clinician; any experience, qualifications, and registration identifier are invented and not verified. Not bookable.";

export const demoDoctors: DemoDoctorSeed[] = [
  {
    key: "doctor-cardiology-01",
    department: "cardiology",
    firstName: "Amina",
    lastName: "Rahman",
    email: "care.demo+cardiology01@example.invalid",
    phone: "+880-0000-000001",
    professionalTitle: "Demo Consultant Cardiologist",
    specialization: "Preventive and General Cardiology",
    qualifications: ["MBBS (demo)", "FCPS Cardiology (demo)"],
    yearsOfExperience: 12,
    consultationFee: 1200,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Heart Clinic",
    location: "Dhanmondi, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for preventive heart-health workflows. ${demoDisclaimer}`,
    image: image("photo-1559839734-2b71ea197ec2", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-cardiology-02",
    department: "cardiology",
    firstName: "Farhan",
    lastName: "Kabir",
    email: "care.demo+cardiology02@example.invalid",
    phone: "+880-0000-000002",
    professionalTitle: "Demo Consultant Cardiologist",
    specialization: "Cardiac Risk Assessment",
    qualifications: ["MBBS (demo)", "MD Internal Medicine (demo)"],
    yearsOfExperience: 9,
    consultationFee: 1000,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Heart Clinic",
    location: "Gulshan, Dhaka",
    languages: ["Bangla", "English", "Hindi"],
    bio: `Demonstration profile for cardiac risk-assessment workflows. ${demoDisclaimer}`,
    image: image("photo-1622253692010-333f2da6031d", "male clinician in waist-up portrait"),
  },
  {
    key: "doctor-neurology-01",
    department: "neurology",
    firstName: "Nusrat",
    lastName: "Jahan",
    email: "care.demo+neurology01@example.invalid",
    phone: "+880-0000-000003",
    professionalTitle: "Demo Consultant Neurologist",
    specialization: "General Neurology",
    qualifications: ["MBBS (demo)", "FCPS Neurology (demo)"],
    yearsOfExperience: 11,
    consultationFee: 1300,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Neuro Centre",
    location: "Uttara, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for neurological-care workflows. ${demoDisclaimer}`,
    image: image("photo-1594824476967-48c8b964273f", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-neurology-02",
    department: "neurology",
    firstName: "Rafiq",
    lastName: "Hasan",
    email: "care.demo+neurology02@example.invalid",
    phone: "+880-0000-000004",
    professionalTitle: "Demo Consultant Neurologist",
    specialization: "Headache and Nerve Health",
    qualifications: ["MBBS (demo)", "MD Neurology (demo)"],
    yearsOfExperience: 8,
    consultationFee: 1100,
    consultationModes: ["online"],
    clinicAffiliation: "CareSync Demonstration Neuro Centre",
    location: "Chattogram",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for headache and nerve-health workflows. ${demoDisclaimer}`,
    image: image("photo-1537368910025-700350fe46c7", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-pediatrics-01",
    department: "pediatrics",
    firstName: "Samira",
    lastName: "Chowdhury",
    email: "care.demo+pediatrics01@example.invalid",
    phone: "+880-0000-000005",
    professionalTitle: "Demo Consultant Pediatrician",
    specialization: "General Pediatrics",
    qualifications: ["MBBS (demo)", "DCH Pediatrics (demo)"],
    yearsOfExperience: 10,
    consultationFee: 900,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Children's Clinic",
    location: "Banani, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for routine child-health workflows. ${demoDisclaimer}`,
    image: image("photo-1643297654416-05795d62e39c", "female doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-pediatrics-02",
    department: "pediatrics",
    firstName: "Imran",
    lastName: "Hossain",
    email: "care.demo+pediatrics02@example.invalid",
    phone: "+880-0000-000006",
    professionalTitle: "Demo Child Health Consultant",
    specialization: "Child Wellness and Development",
    qualifications: ["MBBS (demo)", "FCPS Pediatrics (demo)"],
    yearsOfExperience: 7,
    consultationFee: 850,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Children's Clinic",
    location: "Sylhet",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for child wellness and development workflows. ${demoDisclaimer}`,
    image: image("photo-1582750433449-648ed127bb54", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-dermatology-01",
    department: "dermatology",
    firstName: "Mehnaz",
    lastName: "Islam",
    email: "care.demo+dermatology01@example.invalid",
    phone: "+880-0000-000007",
    professionalTitle: "Demo Consultant Dermatologist",
    specialization: "Medical Dermatology",
    qualifications: ["MBBS (demo)", "DDV Dermatology (demo)"],
    yearsOfExperience: 13,
    consultationFee: 1000,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Skin Centre",
    location: "Dhanmondi, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for general skin-health workflows. ${demoDisclaimer}`,
    image: image("photo-1659353888633-bc0db91345df", "female clinician in waist-up portrait"),
  },
  {
    key: "doctor-dermatology-02",
    department: "dermatology",
    firstName: "Tanvir",
    lastName: "Ahmed",
    email: "care.demo+dermatology02@example.invalid",
    phone: "+880-0000-000008",
    professionalTitle: "Demo Consultant Dermatologist",
    specialization: "Clinical and Cosmetic Dermatology",
    qualifications: ["MBBS (demo)", "FCPS Dermatology (demo)"],
    yearsOfExperience: 6,
    consultationFee: 950,
    consultationModes: ["online"],
    clinicAffiliation: "CareSync Demonstration Skin Centre",
    location: "Rajshahi",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for dermatology-care workflows. ${demoDisclaimer}`,
    image: image("photo-1612349317150-e413f6a5b16d", "male doctor in bright white-coat waist-up portrait"),
  },
  {
    key: "doctor-orthopedics-01",
    department: "orthopedics",
    firstName: "Sharmin",
    lastName: "Akter",
    email: "care.demo+orthopedics01@example.invalid",
    phone: "+880-0000-000009",
    professionalTitle: "Demo Consultant Orthopedic Surgeon",
    specialization: "Joint and Musculoskeletal Care",
    qualifications: ["MBBS (demo)", "MS Orthopedics (demo)"],
    yearsOfExperience: 14,
    consultationFee: 1400,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Mobility Clinic",
    location: "Gulshan, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for joint and mobility-care workflows. ${demoDisclaimer}`,
    image: image("photo-1659353886868-753b0c5c5772", "female doctor in bright white-coat stethoscope portrait"),
  },
  {
    key: "doctor-orthopedics-02",
    department: "orthopedics",
    firstName: "Arif",
    lastName: "Mahmood",
    email: "care.demo+orthopedics02@example.invalid",
    phone: "+880-0000-000010",
    professionalTitle: "Demo Orthopedic Consultant",
    specialization: "Sports and Rehabilitation Medicine",
    qualifications: ["MBBS (demo)", "FCPS Orthopedics (demo)"],
    yearsOfExperience: 9,
    consultationFee: 1150,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration Mobility Clinic",
    location: "Khulna",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for rehabilitation workflows. ${demoDisclaimer}`,
    image: image("photo-1637059824899-a441006a6875", "male doctor in waist-up clinical portrait"),
  },
  {
    key: "doctor-general-medicine-01",
    department: "general-medicine",
    firstName: "Zarin",
    lastName: "Tasnim",
    email: "care.demo+general01@example.invalid",
    phone: "+880-0000-000011",
    professionalTitle: "Demo Internal Medicine Consultant",
    specialization: "Primary and Adult Care",
    qualifications: ["MBBS (demo)", "FCPS Medicine (demo)"],
    yearsOfExperience: 15,
    consultationFee: 800,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration General Clinic",
    location: "Mirpur, Dhaka",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for primary-care workflows. ${demoDisclaimer}`,
    image: image("photo-1666214280557-f1b5022eb634", "female clinical specialist in waist-up portrait"),
  },
  {
    key: "doctor-general-medicine-02",
    department: "general-medicine",
    firstName: "Mahmudul",
    lastName: "Karim",
    email: "care.demo+general02@example.invalid",
    phone: "+880-0000-000012",
    professionalTitle: "Demo General Physician",
    specialization: "Family and Preventive Medicine",
    qualifications: ["MBBS (demo)", "MPH Public Health (demo)"],
    yearsOfExperience: 5,
    consultationFee: 700,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Demonstration General Clinic",
    location: "Barishal",
    languages: ["Bangla", "English"],
    bio: `Demonstration profile for family and preventive-care workflows. ${demoDisclaimer}`,
    image: image("photo-1622902046580-2b47f47f5471", "male doctor in waist-up clinical portrait"),
  },
];

export const unsplashLicenseUrl = "https://unsplash.com/license";
