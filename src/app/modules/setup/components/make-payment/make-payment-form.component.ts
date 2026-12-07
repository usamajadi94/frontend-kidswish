import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { BaseComponent } from 'app/core/Base/base/base.component';
import { GenericService } from 'app/core/Base/services/generic.service';
import { ToastService } from 'app/core/toaster/toast.service';
import { BftInputDateComponent } from 'app/modules/shared/components/fields/bft-input-date/bft-input-date.component';
import { BftSelectComponent } from 'app/modules/shared/components/fields/bft-select/bft-select.component';
import { BftInputCurrencyComponent } from 'app/modules/shared/components/fields/bft-input-currency/bft-input-currency.component';
import { BftTextareaComponent } from 'app/modules/shared/components/fields/bft-textarea/bft-textarea.component';
import { MessageModalService } from 'app/modules/shared/services/message.service';
import { ModalService } from 'app/modules/shared/services/modal.service';
import { DrpService } from 'app/modules/shared/services/drp.service';
import { LocalStorageService } from 'app/core/auth/localStorage.service';
import { apiUrls } from 'app/modules/shared/services/api-url';
import { componentRegister } from 'app/modules/shared/services/component-register';
import { PaymentTransaction } from '../../models/payment-transaction';
import { DecimalPipe } from '@angular/common';
import { VendorFormComponent } from '../vendor/vendor-form.component';

interface BulkLine {
    Date: string;
    PaymentType: string | null;
    FromPartyID: number | null;
    Amount: number | null;
    ToPartyID: number | null;
    Notes: string;
}

@Component({
    selector: 'app-make-payment-form',
    standalone: true,
    imports: [FormsModule, BftInputDateComponent, BftSelectComponent, BftInputCurrencyComponent, BftTextareaComponent, DecimalPipe],
    templateUrl: './make-payment-form.component.html',
    styleUrl: './make-payment-form.component.scss',
})
export class MakePaymentFormComponent extends BaseComponent<PaymentTransaction, MakePaymentFormComponent> {
    private _drpService = inject(DrpService);
    private _http = inject(HttpClient);
    private _localStorage = inject(LocalStorageService);

    paymentTypes = [
        { ID: 'Cash', Name: 'Cash' },
        { ID: 'Bank Transfer', Name: 'Bank Transfer' },
        { ID: 'Cheque', Name: 'Cheque' },
        { ID: 'Online Transfer', Name: 'Online Transfer' },
    ];
    bulkPaymentTypes = this.paymentTypes.filter(t => t.ID !== 'Cash');

    bankAccounts: any[] = [];
    get bulkBankAccounts(): any[] { return this.bankAccounts.filter(b => b.Type !== 'Cash'); }
    vendors: any[] = [];
    pettyCashList: any[] = [];
    expenseCategories: any[] = [];

    isDailyExpense = false;
    dailyExpensePettyCashID: number | null = null;
    dailyExpenseCategoryID: number | null = null;

    isVendorTransfer = false;

    bulkLines: BulkLine[] = [];

    get bulkTotal(): number {
        return this.bulkLines.reduce((s, l) => s + (parseFloat(l.Amount as any) || 0), 0);
    }

    constructor(
        private genSer: GenericService,
        private msgSer: MessageModalService,
        private modalSer: ModalService,
        private toasterSer: ToastService,
        public activatedRoute: ActivatedRoute
    ) {
        super(genSer, msgSer, modalSer, toasterSer, activatedRoute);
        this.setControllerName(apiUrls.paymentTransactionController);
        this.setFormTitle(componentRegister.makePayment.Title);
    }

    override ngOnInit(): void {
        super.ngOnInit();
        this._drpService.getBankAccountDrp().subscribe({ next: (res: any) => { this.bankAccounts = res; } });
        this._drpService.getVendorDrp().subscribe({ next: (res: any) => { this.vendors = res; } });
        this._drpService.getPettyCashDrp().subscribe({ next: (res: any) => { this.pettyCashList = res; } });
        this._drpService.getExpenseCategoryDrp().subscribe({ next: (res: any) => { this.expenseCategories = res; } });
    }

    public override AfterGetData(): void {
        this.isVendorTransfer = this.formData.TransactionType === 'vendor_transfer';
        this.isDailyExpense = this.formData.TransactionType === 'topup';
    }

    public override InitializeObject(): void {
        this.formData = new PaymentTransaction();
        this.formData.Date = new Date() as any;
        this.formData.TransactionType = 'payment';
        this.formData.FromPartyType = 'bank_account';
        this.formData.ToPartyType = 'vendor';
        this.formData.SCode = 'pay_02';
        this.isDailyExpense = false;
        this.isVendorTransfer = false;
        this.bulkLines = [
            { Date: MakePaymentFormComponent._today(), PaymentType: null, FromPartyID: null, Amount: null, ToPartyID: null, Notes: '' },
        ];
    }

    // new Date().toISOString() reads the UTC calendar date, which rolls back a day for
    // any PKT time before 05:00 — build the date string from local getters instead.
    private static _today(): string {
        const d = new Date();
        return `${d.getFullYear()}-${('0'+(d.getMonth()+1)).slice(-2)}-${('0'+d.getDate()).slice(-2)}`;
    }

    openNewVendor(): void {
        this.modalSer.openModal({ component: VendorFormComponent, title: componentRegister.vendor?.Title || 'Vendor' })
            .afterClose.subscribe((saved: boolean) => {
                if (!saved) return;
                this._drpService.getVendorDrp().subscribe({ next: (res: any) => { this.vendors = res || []; } });
            });
    }

    addLine() {
        const lastDate = this.bulkLines.length ? this.bulkLines[this.bulkLines.length - 1].Date : MakePaymentFormComponent._today();
        this.bulkLines.push({ Date: lastDate, PaymentType: null, FromPartyID: null, Amount: null, ToPartyID: null, Notes: '' });
    }

    removeLine(i: number) {
        this.bulkLines.splice(i, 1);
    }

    override async InsertRecord(): Promise<void> {
        if (this.primaryKey > 0 || this.isVendorTransfer) {
            return super.InsertRecord();
        }

        // Bulk add path
        const validLines = this.bulkLines.filter(l => (parseFloat(l.Amount as any) || 0) > 0);
        this.validation = [];
        if (validLines.length === 0) this.validation.push('At least one line with an amount is required.');
        validLines.forEach((l, i) => {
            if (!l.Date) this.validation.push(`Row ${i + 1}: Date is required.`);
            if (!l.PaymentType) this.validation.push(`Row ${i + 1}: Payment Type is required.`);
            if (!l.FromPartyID) this.validation.push(`Row ${i + 1}: Bank Account is required.`);
        });
        if (this.validation.length > 0) {
            this.modalSer.validationModal(this.validation);
            return;
        }

        this.isSubmitLoading = true;
        const headers = new HttpHeaders({
            uid: this._localStorage.uid,
            cid: this._localStorage.cid,
            eid: this._localStorage.eid,
        });

        try {
            const items = validLines.map(line => ({
                Date: line.Date,
                Amount: parseFloat(line.Amount as any),
                PaymentType: line.PaymentType,
                FromPartyType: 'bank_account',
                FromPartyID: line.FromPartyID,
                ToPartyType: line.ToPartyID ? 'vendor' : null,
                ToPartyID: line.ToPartyID || null,
                TransactionType: 'payment',
                Notes: line.Notes || null,
                SCode: 'pay_02',
            }));
            await firstValueFrom(
                this._http.post(`${apiUrls.server}${apiUrls.paymentTransactionController}/bulk`, { Items: items }, { headers })
            );
            this.msgSer.success(`${validLines.length} payment(s) saved successfully!`);
            this.isCreated = true;
            this.isSubmitLoading = false;
            this.modalSer.closeModal(true);
        } catch (e: any) {
            this.isSubmitLoading = false;
            this.toasterSer.openResult(e.status || 500);
        }
    }

    override BeforeUpSert(): void {
        if (this.formData.Date) {
            this.formData.Date = this.toDateOnlyString(this.formData.Date) as any;
        }
        if (this.isVendorTransfer) {
            this.formData.TransactionType = 'vendor_transfer';
            this.formData.FromPartyType = 'vendor';
            this.formData.ToPartyType = 'vendor';
            this.formData.SCode = 'pay_04';
        } else if (this.isDailyExpense) {
            this.formData.TransactionType = 'topup';
            this.formData.FromPartyType = 'bank_account';
            this.formData.ToPartyType = 'petty_cash';
            this._vendorIdForExpense = this.formData.ToPartyID;
            this.formData.ToPartyID = this.dailyExpensePettyCashID;
            this.formData.SCode = 'pay_03';
        } else {
            this.formData.TransactionType = 'payment';
            this.formData.FromPartyType = 'bank_account';
            this.formData.ToPartyType = 'vendor';
            this.formData.SCode = 'pay_02';
        }
    }

    private _vendorIdForExpense: number | null = null;

    override AfterUpsert(data: PaymentTransaction): void {
        if (!this.isDailyExpense) return;

        const headers = new HttpHeaders({
            uid: this._localStorage.uid,
            cid: this._localStorage.cid,
            eid: this._localStorage.eid,
        });

        const expense = {
            Date: this.formData.Date,
            Amount: this.formData.Amount,
            PettyCashID: this.dailyExpensePettyCashID,
            ExpenseCategoryID: this.dailyExpenseCategoryID,
            VendorID: this._vendorIdForExpense || null,
            Notes: this.formData.Notes || null,
            SCode: componentRegister.expense?.SCode || 'set_05',
        };

        this._http.post(`${apiUrls.server}${apiUrls.expenseController}`, expense, { headers }).subscribe({
            error: (e) => console.error('Failed to create expense entry:', e),
        });
    }

    private toDateOnlyString(value: any): string {
        const d = value instanceof Date ? value : new Date(value);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    override ValidateBeforeSave(formData: PaymentTransaction): boolean {
        this.validation = [];
        if (!formData.Date) this.validation.push('Date is required.');
        if (!formData.Amount || formData.Amount <= 0) this.validation.push('Amount must be greater than 0.');
        if (this.isVendorTransfer) {
            if (!formData.FromPartyID) this.validation.push('From Vendor is required.');
            if (!formData.ToPartyID) this.validation.push('To Vendor is required.');
            if (formData.FromPartyID && formData.ToPartyID && formData.FromPartyID === formData.ToPartyID) {
                this.validation.push('From Vendor and To Vendor cannot be the same.');
            }
        } else {
            if (!formData.PaymentType) this.validation.push('Payment Type is required.');
            if (!formData.FromPartyID) this.validation.push('Bank Account is required.');
            if (this.isDailyExpense) {
                if (!this.dailyExpensePettyCashID) this.validation.push('Daily Expense Account is required.');
                if (!this.dailyExpenseCategoryID) this.validation.push('Expense Category is required.');
            } else {
                if (!formData.ToPartyID) this.validation.push('Vendor is required.');
            }
        }
        return this.validation.length > 0;
    }
}
