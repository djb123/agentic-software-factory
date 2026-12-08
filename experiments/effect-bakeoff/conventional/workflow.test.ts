import { registerBehavioralSuite } from "../tests/harness.js";
import { runWorkflow } from "./workflow.js";

registerBehavioralSuite("Candidate A", runWorkflow);
