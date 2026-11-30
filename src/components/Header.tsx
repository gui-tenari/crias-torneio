import logo from "../assets/logo-crias.png";

export function Header() {
  return (
    <header className="header">
      <div className="header__inner">
        <img className="header__logo" src={logo} alt="Crias do Box" width="56" height="56" />
        <div>
          <div className="header__title">Crias do Box</div>
          <div className="header__edition">3ª edição</div>
        </div>
      </div>
    </header>
  );
}
