import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { BaseComponent } from 'app/core/Base/base/base.component';
import { GenericService } from 'app/core/Base/services/generic.service';
import { ToastService } from 'app/core/toaster/toast.service';
import { BftCheckboxComponent } from 'app/modules/shared/components/fields/bft-checkbox/bft-checkbox.component';
import { BftInputTextComponent } from 'app/modules/shared/components/fields/bft-input-text/bft-input-text.component';
import { BftSelectComponent } from 'app/modules/shared/components/fields/bft-select/bft-select.component';
import { MessageModalService } from 'app/modules/shared/services/message.service';
import { ModalService } from 'app/modules/shared/services/modal.service';
import { DrpService } from 'app/modules/shared/services/drp.service';
import { apiUrls } from 'app/modules/shared/services/api-url';
import { componentRegister } from 'app/modules/shared/services/component-register';
import { Employee } from '../../models/employee';

@Component({
    selector: 'app-employee-form',
    standalone: true,
    imports: [FormsModule, BftInputTextComponent, BftSelectComponent, BftCheckboxComponent],
    templateUrl: './employee-form.component.html',
    styleUrl: './employee-form.component.scss',
})
export class EmployeeFormComponent extends BaseComponent<Employee, EmployeeFormComponent> {
    private _drpService = inject(DrpService);

    departments: any[] = [];

    constructor(
        private genSer: GenericService,
        private msgSer: MessageModalService,
        private modalSer: ModalService,
        private toasterSer: ToastService,
        public activatedRoute: ActivatedRoute
    ) {
        super(genSer, msgSer, modalSer, toasterSer, activatedRoute);
        this.setControllerName(apiUrls.employeeController);
        this.setFormTitle(componentRegister.employee.Title);
    }

    override ngOnInit(): void {
        super.ngOnInit();
        this._drpService.getDepartmentDrp().subscribe({
            next: (res: any) => { this.departments = res; },
        });
    }

    public override InitializeObject(): void {
        this.formData = new Employee();
    }

    override ValidateBeforeSave(formData: Employee): boolean {
        this.validation = [];
        if (!formData.Name || formData.Name.trim() === '') {
            this.validation.push('Name is required.');
        }
        return this.validation.length > 0;
    }
}
