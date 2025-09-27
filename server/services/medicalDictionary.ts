// Medical terminology dictionary for normalization and reference ranges
export interface TestDefinition {
  standardName: string;
  aliases: string[];
  standardUnit: string;
  unitConversions: Record<string, number>;
  referenceRange: {
    low: number;
    high: number;
  };
}

export const medicalDictionary: Record<string, TestDefinition> = {
  hemoglobin: {
    standardName: "Hemoglobin",
    aliases: ["hemglobin", "hgb", "hb", "hemoglobine", "haemoglobin"],
    standardUnit: "g/dL",
    unitConversions: {
      "g/dl": 1,
      "g/l": 0.1,
      "mg/ml": 0.1,
    },
    referenceRange: {
      low: 12.0,
      high: 15.0,
    },
  },
  wbc: {
    standardName: "WBC",
    aliases: ["white blood cell", "white blood cells", "wbc count", "leukocyte", "leukocytes"],
    standardUnit: "/μL",
    unitConversions: {
      "/ul": 1,
      "/μl": 1,
      "/microl": 1,
      "cells/ul": 1,
      "cells/μl": 1,
      "/mm3": 1,
    },
    referenceRange: {
      low: 4000,
      high: 11000,
    },
  },
  glucose: {
    standardName: "Glucose",
    aliases: ["blood glucose", "blood sugar", "fasting glucose", "random glucose"],
    standardUnit: "mg/dL",
    unitConversions: {
      "mg/dl": 1,
      "mmol/l": 18.0182,
    },
    referenceRange: {
      low: 70,
      high: 100,
    },
  },
  cholesterol: {
    standardName: "Total Cholesterol",
    aliases: ["total cholesterol", "cholesterol total", "chol"],
    standardUnit: "mg/dL",
    unitConversions: {
      "mg/dl": 1,
      "mmol/l": 38.67,
    },
    referenceRange: {
      low: 0,
      high: 200,
    },
  },
  rbc: {
    standardName: "RBC",
    aliases: ["red blood cell", "red blood cells", "rbc count", "erythrocyte", "erythrocytes"],
    standardUnit: "million/μL",
    unitConversions: {
      "million/ul": 1,
      "million/μl": 1,
      "x10^6/ul": 1,
      "x10^6/μl": 1,
    },
    referenceRange: {
      low: 4.2,
      high: 5.4,
    },
  },
  hematocrit: {
    standardName: "Hematocrit",
    aliases: ["hct", "packed cell volume", "pcv"],
    standardUnit: "%",
    unitConversions: {
      "%": 1,
      "fraction": 100,
    },
    referenceRange: {
      low: 36,
      high: 46,
    },
  },
};

export const commonTypos: Record<string, string> = {
  "hemglobin": "hemoglobin",
  "hemoglobine": "hemoglobin",
  "haemoglobin": "hemoglobin",
  "hgh": "high",
  "lw": "low",
  "norml": "normal",
  "gluc": "glucose",
  "chol": "cholesterol",
  "/ul": "/μL",
  "ug/dl": "μg/dL",
  "mg/dl": "mg/dL",
};

export function normalizeTestName(testName: string): string | null {
  const cleanName = testName.toLowerCase().trim();
  
  // Check for direct matches in dictionary
  for (const [key, definition] of Object.entries(medicalDictionary)) {
    // Check if the clean name matches the dictionary key directly
    if (cleanName === key.toLowerCase()) {
      return definition.standardName;
    }
    
    // Check if the clean name includes any of the aliases
    const foundAlias = definition.aliases.find(alias => {
      const aliasLower = alias.toLowerCase();
      return cleanName.includes(aliasLower);
    });
    
    if (foundAlias) {
      return definition.standardName;
    }
  }
  
  return null;
}

export function normalizeUnit(unit: string, testName: string): string {
  const cleanUnit = unit.toLowerCase().trim();
  
  // Apply common typo corrections
  let correctedUnit = commonTypos[cleanUnit] || cleanUnit;
  
  // Find the test definition
  const testDef = Object.values(medicalDictionary).find(def => 
    def.standardName.toLowerCase() === testName.toLowerCase()
  );
  
  if (testDef && testDef.unitConversions[correctedUnit]) {
    return testDef.standardUnit;
  }
  
  return correctedUnit;
}

export function convertValue(value: number, fromUnit: string, toUnit: string, testName: string): number {
  const testDef = Object.values(medicalDictionary).find(def => 
    def.standardName.toLowerCase() === testName.toLowerCase()
  );
  
  if (!testDef) return value;
  
  const fromConversion = testDef.unitConversions[fromUnit.toLowerCase()];
  const toConversion = testDef.unitConversions[toUnit.toLowerCase()];
  
  if (fromConversion && toConversion) {
    return (value * fromConversion) / toConversion;
  }
  
  return value;
}
