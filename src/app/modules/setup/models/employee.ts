import { componentRegister } from "app/modules/shared/services/component-register";

export class Employee {
    ID: number = 0;
    Name: string = null;
    DepartmentID: number = null;
    Designation: string = null;
    PhoneNo: string = null;
    IsActive: boolean = true;
    SCode: string = componentRegister.employee.SCode;
}
